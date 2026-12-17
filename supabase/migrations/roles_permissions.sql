-- ============================================================
-- Rôles : chaque rôle ne peut écrire que ce que son métier lui permet
-- À exécuter dans Supabase : Dashboard → SQL Editor → New Query → coller et Run
-- À exécuter AVANT de fusionner la branche claude/roles-permissions.
-- ============================================================
--
-- Avant : les menus cachaient les pages selon le rôle, mais la base laissait
-- tous les membres (y compris "lecteur" et "comptable") créer, modifier ou
-- supprimer ventes, clients, dépenses, crédits… en appelant l'API.
--
-- Règles appliquées (lecture : inchangée pour tous les membres de l'entreprise) :
--
--   Ventes, lignes de vente ....... créer/modifier : owner, admin, vendeur
--                                   supprimer      : owner, admin
--   Stock (mouvements) ............ créer          : owner, admin, vendeur
--   Clients, crédits, rembourst ... créer/modifier : owner, admin, vendeur, comptable
--                                   supprimer      : owner, admin
--   Dépenses, factures ............ tout           : owner, admin, comptable
--   Commandes de la boutique ...... traiter        : owner, admin, vendeur
--                                   supprimer      : owner, admin
--   Boutique (paramètres, vitrine)  tout           : owner, admin
--   Lecteur ....................... consultation uniquement
--
-- Ce sont des règles "restrictives" : elles s'ajoutent aux règles existantes
-- (même entreprise, abonnement actif) sans les remplacer.

-- ------------------------------------------------------------
-- 1. Le rôle de l'utilisateur connecté fait-il partie de la liste ?
-- ------------------------------------------------------------

create or replace function public.role_autorise(p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select p.role_plateforme = 'super_admin' or lower(coalesce(p.role, '')) = any (p_roles)
      from profils p
      where p.id = auth.uid()
    ),
    false
  )
$$;

revoke all on function public.role_autorise(text[]) from public, anon;
grant execute on function public.role_autorise(text[]) to authenticated;

-- ------------------------------------------------------------
-- 2. Règles par table
-- ------------------------------------------------------------

drop policy if exists role_insert on public.ventes;
create policy role_insert on public.ventes
  as restrictive for insert to authenticated
  with check ((select public.role_autorise(array['owner', 'admin', 'vendeur'])));

drop policy if exists role_update on public.ventes;
create policy role_update on public.ventes
  as restrictive for update to authenticated
  using ((select public.role_autorise(array['owner', 'admin', 'vendeur'])))
  with check ((select public.role_autorise(array['owner', 'admin', 'vendeur'])));

drop policy if exists role_delete on public.ventes;
create policy role_delete on public.ventes
  as restrictive for delete to authenticated
  using ((select public.role_autorise(array['owner', 'admin'])));

drop policy if exists role_insert on public.vente_lignes;
create policy role_insert on public.vente_lignes
  as restrictive for insert to authenticated
  with check ((select public.role_autorise(array['owner', 'admin', 'vendeur'])));

drop policy if exists role_update on public.vente_lignes;
create policy role_update on public.vente_lignes
  as restrictive for update to authenticated
  using ((select public.role_autorise(array['owner', 'admin', 'vendeur'])))
  with check ((select public.role_autorise(array['owner', 'admin', 'vendeur'])));

drop policy if exists role_delete on public.vente_lignes;
create policy role_delete on public.vente_lignes
  as restrictive for delete to authenticated
  using ((select public.role_autorise(array['owner', 'admin'])));

drop policy if exists role_insert on public.mouvements_stock;
create policy role_insert on public.mouvements_stock
  as restrictive for insert to authenticated
  with check ((select public.role_autorise(array['owner', 'admin', 'vendeur'])));

drop policy if exists role_update on public.mouvements_stock;
create policy role_update on public.mouvements_stock
  as restrictive for update to authenticated
  using ((select public.role_autorise(array['owner', 'admin'])))
  with check ((select public.role_autorise(array['owner', 'admin'])));

drop policy if exists role_delete on public.mouvements_stock;
create policy role_delete on public.mouvements_stock
  as restrictive for delete to authenticated
  using ((select public.role_autorise(array['owner', 'admin'])));

drop policy if exists role_insert on public.clients;
create policy role_insert on public.clients
  as restrictive for insert to authenticated
  with check ((select public.role_autorise(array['owner', 'admin', 'vendeur', 'comptable'])));

drop policy if exists role_update on public.clients;
create policy role_update on public.clients
  as restrictive for update to authenticated
  using ((select public.role_autorise(array['owner', 'admin', 'vendeur', 'comptable'])))
  with check ((select public.role_autorise(array['owner', 'admin', 'vendeur', 'comptable'])));

drop policy if exists role_delete on public.clients;
create policy role_delete on public.clients
  as restrictive for delete to authenticated
  using ((select public.role_autorise(array['owner', 'admin'])));

drop policy if exists role_insert on public.credits_clients;
create policy role_insert on public.credits_clients
  as restrictive for insert to authenticated
  with check ((select public.role_autorise(array['owner', 'admin', 'vendeur', 'comptable'])));

drop policy if exists role_update on public.credits_clients;
create policy role_update on public.credits_clients
  as restrictive for update to authenticated
  using ((select public.role_autorise(array['owner', 'admin', 'vendeur', 'comptable'])))
  with check ((select public.role_autorise(array['owner', 'admin', 'vendeur', 'comptable'])));

drop policy if exists role_delete on public.credits_clients;
create policy role_delete on public.credits_clients
  as restrictive for delete to authenticated
  using ((select public.role_autorise(array['owner', 'admin'])));

drop policy if exists role_insert on public.remboursements_credit;
create policy role_insert on public.remboursements_credit
  as restrictive for insert to authenticated
  with check ((select public.role_autorise(array['owner', 'admin', 'vendeur', 'comptable'])));

drop policy if exists role_update on public.remboursements_credit;
create policy role_update on public.remboursements_credit
  as restrictive for update to authenticated
  using ((select public.role_autorise(array['owner', 'admin', 'vendeur', 'comptable'])))
  with check ((select public.role_autorise(array['owner', 'admin', 'vendeur', 'comptable'])));

drop policy if exists role_delete on public.remboursements_credit;
create policy role_delete on public.remboursements_credit
  as restrictive for delete to authenticated
  using ((select public.role_autorise(array['owner', 'admin'])));

drop policy if exists role_insert on public.depenses;
create policy role_insert on public.depenses
  as restrictive for insert to authenticated
  with check ((select public.role_autorise(array['owner', 'admin', 'comptable'])));

drop policy if exists role_update on public.depenses;
create policy role_update on public.depenses
  as restrictive for update to authenticated
  using ((select public.role_autorise(array['owner', 'admin', 'comptable'])))
  with check ((select public.role_autorise(array['owner', 'admin', 'comptable'])));

drop policy if exists role_delete on public.depenses;
create policy role_delete on public.depenses
  as restrictive for delete to authenticated
  using ((select public.role_autorise(array['owner', 'admin', 'comptable'])));

drop policy if exists role_insert on public.factures;
create policy role_insert on public.factures
  as restrictive for insert to authenticated
  with check ((select public.role_autorise(array['owner', 'admin', 'comptable'])));

drop policy if exists role_update on public.factures;
create policy role_update on public.factures
  as restrictive for update to authenticated
  using ((select public.role_autorise(array['owner', 'admin', 'comptable'])))
  with check ((select public.role_autorise(array['owner', 'admin', 'comptable'])));

drop policy if exists role_delete on public.factures;
create policy role_delete on public.factures
  as restrictive for delete to authenticated
  using ((select public.role_autorise(array['owner', 'admin', 'comptable'])));

drop policy if exists role_update on public.commandes;
create policy role_update on public.commandes
  as restrictive for update to authenticated
  using ((select public.role_autorise(array['owner', 'admin', 'vendeur'])))
  with check ((select public.role_autorise(array['owner', 'admin', 'vendeur'])));

drop policy if exists role_delete on public.commandes;
create policy role_delete on public.commandes
  as restrictive for delete to authenticated
  using ((select public.role_autorise(array['owner', 'admin'])));

drop policy if exists role_insert on public.boutiques;
create policy role_insert on public.boutiques
  as restrictive for insert to authenticated
  with check ((select public.role_autorise(array['owner', 'admin'])));

drop policy if exists role_update on public.boutiques;
create policy role_update on public.boutiques
  as restrictive for update to authenticated
  using ((select public.role_autorise(array['owner', 'admin'])))
  with check ((select public.role_autorise(array['owner', 'admin'])));

drop policy if exists role_delete on public.boutiques;
create policy role_delete on public.boutiques
  as restrictive for delete to authenticated
  using ((select public.role_autorise(array['owner', 'admin'])));

drop policy if exists role_insert on public.boutique_produits;
create policy role_insert on public.boutique_produits
  as restrictive for insert to authenticated
  with check ((select public.role_autorise(array['owner', 'admin'])));

drop policy if exists role_update on public.boutique_produits;
create policy role_update on public.boutique_produits
  as restrictive for update to authenticated
  using ((select public.role_autorise(array['owner', 'admin'])))
  with check ((select public.role_autorise(array['owner', 'admin'])));

drop policy if exists role_delete on public.boutique_produits;
create policy role_delete on public.boutique_produits
  as restrictive for delete to authenticated
  using ((select public.role_autorise(array['owner', 'admin'])));

-- ------------------------------------------------------------
-- 3. Fonctions SECURITY DEFINER (elles contournent la RLS) : même contrôle
-- ------------------------------------------------------------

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

  if not public.mon_entreprise_active() then
    raise exception 'Abonnement expiré ou suspendu : contactez l''administrateur.' using errcode = '42501';
  end if;

  if not public.role_autorise(array['owner', 'admin', 'vendeur']) then
    raise exception 'Votre rôle ne permet pas de modifier le stock.' using errcode = '42501';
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

create or replace function public.supprimer_vente(p_vente_id ventes.id%type)
returns void
language plpgsql
security definer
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

  if not public.mon_entreprise_active() then
    raise exception 'Abonnement expiré ou suspendu : contactez l''administrateur.' using errcode = '42501';
  end if;

  if not public.role_autorise(array['owner', 'admin']) then
    raise exception 'Seuls le propriétaire et les administrateurs peuvent supprimer une vente.' using errcode = '42501';
  end if;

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
end;
$$;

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

  if not public.role_autorise(array['owner', 'admin', 'vendeur']) then
    raise exception 'Votre rôle ne permet pas de modifier le stock.' using errcode = '42501';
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
