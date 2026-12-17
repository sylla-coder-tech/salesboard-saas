-- ============================================================
-- Stock : stock avant / après chaque mouvement
-- À exécuter dans Supabase : Dashboard → SQL Editor → New Query → coller et Run
-- À exécuter AVANT de fusionner la branche claude/stock-historique.
-- ============================================================
--
-- Chaque mouvement de stock garde le stock avant et après (ex. 5 → 20), pour
-- savoir à tout moment combien il y avait après le dernier réapprovisionnement.
-- Les anciens mouvements n'ont pas cette information (affichés « — »).

-- 1. Colonnes
alter table public.mouvements_stock add column if not exists stock_avant numeric;
alter table public.mouvements_stock add column if not exists stock_apres numeric;

create index if not exists idx_mouvements_stock_produit
  on public.mouvements_stock (entreprise_id, produit_id, created_at desc);

-- 2. Remplissage automatique pour les mouvements créés ailleurs
--    (ventes, suppressions de vente…) : ils sont enregistrés juste APRÈS la
--    mise à jour du stock, donc le stock actuel est le stock "après".
create or replace function public.completer_mouvement_stock()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_stock numeric;
begin
  if new.stock_apres is not null then
    return new;
  end if;

  select stock into v_stock
  from produits
  where id = new.produit_id
    and entreprise_id = new.entreprise_id;

  if v_stock is null then
    return new;
  end if;

  new.stock_apres := v_stock;
  new.stock_avant := case new.type_mouvement
    when 'entree' then v_stock - new.quantite
    when 'sortie' then v_stock + new.quantite
    else null  -- ajustement : le stock avant n'est pas connu ici
  end;
  return new;
end;
$$;

drop trigger if exists completer_mouvement_stock on public.mouvements_stock;
create trigger completer_mouvement_stock
  before insert on public.mouvements_stock
  for each row execute function public.completer_mouvement_stock();

-- 3. Mouvement de stock en une seule opération (page Stock)
--    Avant : lecture du stock dans le navigateur puis écriture, et pour un
--    vendeur le stock n'était pas modifié (règles des produits réservées aux
--    owner/admin) alors que le mouvement était enregistré.
create or replace function public.ajouter_mouvement_stock(
  p_produit_id bigint,
  p_type       text,
  p_quantite   numeric,
  p_note       text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entreprise uuid;
  v_avant      numeric;
  v_apres      numeric;
  v_mouvement  mouvements_stock%rowtype;
begin
  select entreprise_id into v_entreprise
  from profils
  where id = auth.uid();

  if v_entreprise is null then
    raise exception 'Profil ou entreprise introuvable.' using errcode = '42501';
  end if;

  if not public.mon_entreprise_active() then
    raise exception 'Abonnement expiré ou suspendu : contactez l''administrateur.' using errcode = '42501';
  end if;

  if p_type not in ('entree', 'sortie', 'ajustement') then
    raise exception 'Type de mouvement invalide.';
  end if;

  if p_quantite is null or p_quantite < 0 or (p_type <> 'ajustement' and p_quantite = 0) then
    raise exception 'Quantité invalide.';
  end if;

  -- Verrou sur le produit : deux mouvements simultanés ne se marchent pas dessus
  select coalesce(stock, 0) into v_avant
  from produits
  where id = p_produit_id
    and entreprise_id = v_entreprise
  for update;

  if not found then
    raise exception 'Produit introuvable.';
  end if;

  v_apres := case p_type
    when 'entree' then v_avant + p_quantite
    when 'sortie' then v_avant - p_quantite
    else p_quantite
  end;

  if v_apres < 0 then
    raise exception 'Stock insuffisant pour effectuer cette sortie (stock actuel : %).', v_avant;
  end if;

  update produits
  set stock = v_apres
  where id = p_produit_id
    and entreprise_id = v_entreprise;

  insert into mouvements_stock (entreprise_id, produit_id, type_mouvement, quantite, note, stock_avant, stock_apres)
  values (v_entreprise, p_produit_id, p_type, p_quantite, nullif(trim(p_note), ''), v_avant, v_apres)
  returning * into v_mouvement;

  return to_jsonb(v_mouvement);
end;
$$;

revoke all on function public.ajouter_mouvement_stock(bigint, text, numeric, text) from public, anon;
grant execute on function public.ajouter_mouvement_stock(bigint, text, numeric, text) to authenticated;
