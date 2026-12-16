-- ============================================================
-- Ventes transactionnelles
-- À exécuter dans Supabase : Dashboard → SQL Editor → New Query → coller et Run
-- À exécuter AVANT de déployer le front qui appelle creer_vente / supprimer_vente.
-- ============================================================
--
-- Avant : l'enregistrement d'une vente faisait 4 à 6 appels séparés depuis le
-- navigateur (vente, lignes, stock, mouvements). Si l'un échouait au milieu,
-- la vente restait à moitié enregistrée (ex. vente créée mais stock non déduit).
--
-- Maintenant : une seule fonction SQL fait tout dans une transaction.
-- Si une étape échoue, RIEN n'est enregistré.

-- ------------------------------------------------------------
-- 1. decrement_stock : refuse aussi un stock insuffisant (de façon atomique)
-- ------------------------------------------------------------
-- Le contrôle du stock fait dans le navigateur ne suffit pas si deux ventes
-- du même produit sont enregistrées en même temps : le stock pouvait devenir
-- négatif. Ici le contrôle et la déduction se font dans la même requête.

-- Supprime l'ancienne version aux paramètres inversés si elle existe encore
-- (elle provoquait l'erreur "Could not choose the best candidate function").
drop function if exists public.decrement_stock(uuid, bigint, integer);

create or replace function public.decrement_stock(
  p_produit_id    bigint,
  p_entreprise_id uuid,
  p_quantite      integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nom text;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from profils p
    where p.id = auth.uid()
      and p.entreprise_id = p_entreprise_id
  ) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;

  if p_quantite is null or p_quantite <= 0 then
    raise exception 'Quantité invalide (%)', p_quantite;
  end if;

  update produits
  set stock = stock - p_quantite
  where id = p_produit_id
    and entreprise_id = p_entreprise_id
    and coalesce(stock, 0) >= p_quantite;

  if not found then
    select nom into v_nom
    from produits
    where id = p_produit_id
      and entreprise_id = p_entreprise_id;

    if v_nom is null then
      raise exception 'Produit introuvable (id=%, entreprise=%)', p_produit_id, p_entreprise_id;
    end if;

    raise exception 'Stock insuffisant pour le produit "%".', v_nom;
  end if;
end;
$$;

revoke all on function public.decrement_stock(bigint, uuid, integer) from public;
revoke all on function public.decrement_stock(bigint, uuid, integer) from anon;
grant execute on function public.decrement_stock(bigint, uuid, integer) to authenticated;

-- ------------------------------------------------------------
-- 2. creer_vente : vente + lignes + stock + mouvements en une transaction
-- ------------------------------------------------------------
-- p_vente  : les colonnes de la vente (mêmes clés que la table ventes)
-- p_lignes : tableau des lignes (mêmes clés que la table vente_lignes,
--            sans vente_id qui est ajouté ici)
--
-- La fonction est SECURITY INVOKER : les règles RLS de l'utilisateur
-- s'appliquent exactement comme avant. L'entreprise est toujours celle du
-- profil de l'utilisateur connecté, jamais celle envoyée par le navigateur.

create or replace function public.creer_vente(p_vente jsonb, p_lignes jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_entreprise uuid;
  v_cols       text;
  v_vente      jsonb;
  v_ligne      jsonb;
begin
  select entreprise_id into v_entreprise
  from profils
  where id = auth.uid();

  if v_entreprise is null then
    raise exception 'Profil ou entreprise introuvable.' using errcode = '42501';
  end if;

  if jsonb_typeof(p_vente) is distinct from 'object' then
    raise exception 'Vente invalide.';
  end if;

  if jsonb_typeof(p_lignes) is distinct from 'array' or jsonb_array_length(p_lignes) = 0 then
    raise exception 'Ajoutez au moins un produit à la vente.';
  end if;

  -- 1) La vente (les noms de colonnes viennent des clés du JSON ; une clé qui
  --    ne correspond à aucune colonne provoque une erreur)
  p_vente := (p_vente - 'id') || jsonb_build_object('entreprise_id', v_entreprise);

  select string_agg(quote_ident(k), ', ') into v_cols
  from jsonb_object_keys(p_vente) as k;

  execute format(
    'insert into ventes (%1$s)
     select %1$s from jsonb_populate_record(null::ventes, $1)
     returning to_jsonb(ventes.*)',
    v_cols
  )
  into v_vente
  using p_vente;

  -- 2) Les lignes, le stock et les mouvements
  for v_ligne in select value from jsonb_array_elements(p_lignes)
  loop
    v_ligne := (v_ligne - 'id') || jsonb_build_object(
      'entreprise_id', v_entreprise,
      'vente_id', v_vente -> 'id'
    );

    select string_agg(quote_ident(k), ', ') into v_cols
    from jsonb_object_keys(v_ligne) as k;

    execute format(
      'insert into vente_lignes (%1$s)
       select %1$s from jsonb_populate_record(null::vente_lignes, $1)',
      v_cols
    )
    using v_ligne;

    perform decrement_stock(
      (v_ligne ->> 'produit_id')::bigint,
      v_entreprise,
      (v_ligne ->> 'quantite')::integer
    );

    insert into mouvements_stock (entreprise_id, produit_id, type_mouvement, quantite, note)
    values (
      v_entreprise,
      (v_ligne ->> 'produit_id')::bigint,
      'sortie',
      (v_ligne ->> 'quantite')::integer,
      'Sortie automatique après vente #' || (v_vente ->> 'id')
    );
  end loop;

  return v_vente;
end;
$$;

revoke all on function public.creer_vente(jsonb, jsonb) from public;
revoke all on function public.creer_vente(jsonb, jsonb) from anon;
grant execute on function public.creer_vente(jsonb, jsonb) to authenticated;

-- ------------------------------------------------------------
-- 3. supprimer_vente : remise en stock + suppression en une transaction
-- ------------------------------------------------------------

create or replace function public.supprimer_vente(p_vente_id ventes.id%type)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_entreprise uuid;
  v_ligne      record;
begin
  select entreprise_id into v_entreprise
  from profils
  where id = auth.uid();

  if v_entreprise is null then
    raise exception 'Profil ou entreprise introuvable.' using errcode = '42501';
  end if;

  -- Verrouille la vente : deux suppressions simultanées ne peuvent pas
  -- remettre deux fois le stock.
  perform 1
  from ventes
  where id = p_vente_id
    and entreprise_id = v_entreprise
  for update;

  if not found then
    raise exception 'Vente introuvable.';
  end if;

  for v_ligne in
    select produit_id, quantite
    from vente_lignes
    where vente_id = p_vente_id
      and entreprise_id = v_entreprise
  loop
    update produits
    set stock = coalesce(stock, 0) + v_ligne.quantite
    where id = v_ligne.produit_id
      and entreprise_id = v_entreprise;

    -- Produit supprimé entre-temps : rien à remettre en stock
    if found then
      insert into mouvements_stock (entreprise_id, produit_id, type_mouvement, quantite, note)
      values (
        v_entreprise,
        v_ligne.produit_id,
        'entree',
        v_ligne.quantite,
        'Retour automatique après suppression vente #' || p_vente_id
      );
    end if;
  end loop;

  delete from vente_lignes
  where vente_id = p_vente_id
    and entreprise_id = v_entreprise;

  delete from ventes
  where id = p_vente_id
    and entreprise_id = v_entreprise;

  if not found then
    raise exception 'Suppression de la vente refusée.' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.supprimer_vente(ventes.id%type) from public;
revoke all on function public.supprimer_vente(ventes.id%type) from anon;
grant execute on function public.supprimer_vente(ventes.id%type) to authenticated;
