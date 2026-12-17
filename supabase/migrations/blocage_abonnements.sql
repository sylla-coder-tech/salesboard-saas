-- ============================================================
-- Abonnements : expiration des abonnements payants + blocage en base
-- des comptes expirés ou suspendus
-- À exécuter dans Supabase : Dashboard → SQL Editor → New Query → coller et Run
-- À exécuter AVANT de fusionner la branche claude/blocage-abonnements.
-- ============================================================
--
-- 1. Les abonnements payants ("actif") expirent eux aussi à leur date de fin.
--    Jusqu'ici, la page d'administration ne fixait une date de fin qu'à la
--    création : une entreprise passée d'essai à actif gardait la date de fin
--    de son ESSAI. Pour ne bloquer aucun client payant par erreur, ce script
--    efface la date de fin de tous les abonnements actifs (= sans échéance,
--    comme aujourd'hui) et les liste à la fin : fixez ensuite leur vraie
--    échéance avec le bouton « Échéance » de la page d'administration.
--
-- 2. Un compte expiré ou suspendu ne peut plus lire ni modifier ses données
--    (ventes, produits, clients, crédits, dépenses, factures, stock,
--    commandes, boutique, IA), même en appelant l'API directement.
--    Il garde l'accès à son profil et à la fiche de son entreprise pour que
--    l'application puisse afficher le message « Accès expiré ».

-- ------------------------------------------------------------
-- 0. Abonnements actifs : on repart sans échéance (liste affichée à la fin)
-- ------------------------------------------------------------

create temp table if not exists _abonnements_sans_echeance (nom text, ancienne_date_fin text);
truncate _abonnements_sans_echeance;

with modifies as (
  update public.entreprises e
  set date_fin_abonnement = null
  from (
    select id, date_fin_abonnement as ancienne
    from public.entreprises
    where lower(statut_abonnement) = 'actif'
      and date_fin_abonnement is not null
  ) avant
  where e.id = avant.id
  returning e.nom, avant.ancienne
)
insert into _abonnements_sans_echeance
select nom, to_char(ancienne, 'DD/MM/YYYY') from modifies;

-- ------------------------------------------------------------
-- 1. L'entreprise de l'utilisateur connecté a-t-elle un accès valide ?
-- ------------------------------------------------------------

create or replace function public.mon_entreprise_active()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select not (
        lower(coalesce(e.statut_abonnement, '')) in ('suspendu', 'expire')
        or (
          lower(coalesce(e.statut_abonnement, '')) in ('essai', 'actif')
          and e.date_fin_abonnement is not null
          and e.date_fin_abonnement < now()
        )
      )
      from profils p
      join entreprises e on e.id = p.entreprise_id
      where p.id = auth.uid()
    ),
    true  -- pas d'entreprise (ex. super admin) : rien à bloquer
  )
$$;

revoke all on function public.mon_entreprise_active() from public, anon;
grant execute on function public.mon_entreprise_active() to authenticated;

-- ------------------------------------------------------------
-- 2. Règles RLS "restrictives" : elles s'ajoutent aux règles existantes
-- ------------------------------------------------------------
-- Elles ne concernent que les données de SA propre entreprise : la boutique
-- publique d'une autre entreprise reste visible normalement.

drop policy if exists abonnement_actif on public.ventes;
create policy abonnement_actif on public.ventes
  as restrictive for all to authenticated
  using (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()))
  with check (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()));

drop policy if exists abonnement_actif on public.vente_lignes;
create policy abonnement_actif on public.vente_lignes
  as restrictive for all to authenticated
  using (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()))
  with check (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()));

drop policy if exists abonnement_actif on public.produits;
create policy abonnement_actif on public.produits
  as restrictive for all to authenticated
  using (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()))
  with check (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()));

drop policy if exists abonnement_actif on public.clients;
create policy abonnement_actif on public.clients
  as restrictive for all to authenticated
  using (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()))
  with check (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()));

drop policy if exists abonnement_actif on public.credits_clients;
create policy abonnement_actif on public.credits_clients
  as restrictive for all to authenticated
  using (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()))
  with check (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()));

drop policy if exists abonnement_actif on public.remboursements_credit;
create policy abonnement_actif on public.remboursements_credit
  as restrictive for all to authenticated
  using (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()))
  with check (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()));

drop policy if exists abonnement_actif on public.depenses;
create policy abonnement_actif on public.depenses
  as restrictive for all to authenticated
  using (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()))
  with check (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()));

drop policy if exists abonnement_actif on public.factures;
create policy abonnement_actif on public.factures
  as restrictive for all to authenticated
  using (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()))
  with check (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()));

drop policy if exists abonnement_actif on public.mouvements_stock;
create policy abonnement_actif on public.mouvements_stock
  as restrictive for all to authenticated
  using (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()))
  with check (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()));

drop policy if exists abonnement_actif on public.commandes;
create policy abonnement_actif on public.commandes
  as restrictive for all to authenticated
  using (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()))
  with check (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()));

drop policy if exists abonnement_actif on public.boutiques;
create policy abonnement_actif on public.boutiques
  as restrictive for all to authenticated
  using (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()))
  with check (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()));

drop policy if exists abonnement_actif on public.boutique_produits;
create policy abonnement_actif on public.boutique_produits
  as restrictive for all to authenticated
  using (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()))
  with check (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()));

drop policy if exists abonnement_actif on public.ai_conversations;
create policy abonnement_actif on public.ai_conversations
  as restrictive for all to authenticated
  using (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()))
  with check (entreprise_id is distinct from (select public.mon_entreprise_id()) or (select public.mon_entreprise_active()));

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

-- ------------------------------------------------------------
-- 4. Expiration automatique : essais ET abonnements payants
-- ------------------------------------------------------------

create or replace function public.expirer_abonnements()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nombre integer;
begin
  update entreprises
  set statut_abonnement = 'expire'
  where lower(statut_abonnement) in ('essai', 'actif')
    and date_fin_abonnement is not null
    and date_fin_abonnement < now();

  get diagnostics v_nombre = row_count;
  return v_nombre;
end;
$$;

revoke all on function public.expirer_abonnements() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'expirer-essais';
select cron.unschedule(jobid) from cron.job where jobname = 'expirer-abonnements';
select cron.schedule('expirer-abonnements', '7 * * * *', $$select public.expirer_abonnements()$$);

drop function if exists public.expirer_essais();

-- ------------------------------------------------------------
-- 5. Résultat : abonnements actifs à qui fixer une échéance
-- ------------------------------------------------------------

select
  nom as entreprise,
  ancienne_date_fin as date_fin_effacee,
  'Fixer la vraie échéance avec le bouton « Échéance »' as a_faire
from _abonnements_sans_echeance
order by nom;
