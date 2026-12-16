-- ============================================================
-- Correctifs des règles de sécurité (RLS)
-- À exécuter dans Supabase : Dashboard → SQL Editor → New Query → coller et Run
-- À exécuter AVANT de déployer le front de la même branche.
-- ============================================================
--
-- Failles corrigées :
--  1. profils     : un utilisateur pouvait modifier SON profil et se donner
--                   role_plateforme = 'super_admin', ou changer d'entreprise_id
--                   pour lire les données de n'importe quelle entreprise.
--  2. membres_entreprise : n'importe quel utilisateur connecté pouvait lire
--                   tous les membres de toutes les entreprises, s'ajouter comme
--                   "owner" d'une autre entreprise ou modifier n'importe quel membre.
--  3. entreprises : un simple membre pouvait modifier l'abonnement de son
--                   entreprise (plan, statut, date de fin, options activées).
--  4. invitations_entreprise : un invité pouvait modifier son invitation
--                   (rôle "owner", autre entreprise) avant de l'accepter.
--  5. commandes   : n'importe qui (même sans compte) pouvait lire TOUTES les
--                   commandes de toutes les boutiques (noms, téléphones, adresses).
--  6. Vues ventes_details, bilan_entreprise, entreprises_saas_overview :
--                   elles contournaient la RLS (ventes et bilans de toutes les
--                   entreprises lisibles par n'importe qui).
--  7. supprimer_vente : un vendeur qui supprimait une vente ne remettait pas
--                   le stock (la RLS des produits le bloquait silencieusement).
--  8. Boutique publique : les produits sont servis par une fonction dédiée
--                   qui n'expose que les champs nécessaires (pas le prix d'achat).

-- ------------------------------------------------------------
-- 0. Fonctions utilitaires (SECURITY DEFINER pour éviter la récursion RLS)
-- ------------------------------------------------------------

create or replace function public.mon_entreprise_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select entreprise_id from profils where id = auth.uid()
$$;

create or replace function public.mon_role_entreprise()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select lower(role) from profils where id = auth.uid()
$$;

create or replace function public.est_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select role_plateforme = 'super_admin' from profils where id = auth.uid()),
    false
  )
$$;

create or replace function public.est_admin_entreprise()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select lower(role) in ('owner', 'admin') from profils where id = auth.uid()),
    false
  )
$$;

revoke all on function public.mon_entreprise_id() from public, anon;
revoke all on function public.mon_role_entreprise() from public, anon;
revoke all on function public.est_super_admin() from public, anon;
revoke all on function public.est_admin_entreprise() from public, anon;
grant execute on function public.mon_entreprise_id() to authenticated;
grant execute on function public.mon_role_entreprise() to authenticated;
grant execute on function public.est_super_admin() to authenticated;
grant execute on function public.est_admin_entreprise() to authenticated;

-- ------------------------------------------------------------
-- 1. profils
-- ------------------------------------------------------------

drop policy if exists profils_select_simple on profils;
drop policy if exists profils_update_simple on profils;

-- Lecture : son profil, les collègues de son entreprise, ou tout si super admin
create policy profils_select on profils
  for select to authenticated
  using (
    id = auth.uid()
    or entreprise_id = public.mon_entreprise_id()
    or public.est_super_admin()
  );

-- Modification : son profil, ceux de son entreprise si owner/admin, ou super admin.
-- Les champs sensibles sont protégés par le trigger ci-dessous.
create policy profils_update on profils
  for update to authenticated
  using (
    id = auth.uid()
    or public.est_super_admin()
    or (entreprise_id = public.mon_entreprise_id() and public.est_admin_entreprise())
  )
  with check (
    id = auth.uid()
    or public.est_super_admin()
    or (entreprise_id = public.mon_entreprise_id() and public.est_admin_entreprise())
  );

create or replace function public.proteger_profil()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Fonctions serveur (service role, triggers SECURITY DEFINER) : pas de restriction
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if public.est_super_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.role_plateforme is not null or new.entreprise_id is not null then
      raise exception 'Création de profil non autorisée.' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.role_plateforme is distinct from old.role_plateforme then
    raise exception 'Modification du rôle plateforme interdite.' using errcode = '42501';
  end if;

  if new.entreprise_id is distinct from old.entreprise_id then
    raise exception 'Changement d''entreprise interdit.' using errcode = '42501';
  end if;

  if new.role is distinct from old.role then
    if old.id = auth.uid() then
      raise exception 'Vous ne pouvez pas modifier votre propre rôle.' using errcode = '42501';
    end if;

    if not public.est_admin_entreprise()
       or old.entreprise_id is distinct from public.mon_entreprise_id() then
      raise exception 'Modification du rôle non autorisée.' using errcode = '42501';
    end if;

    if lower(coalesce(new.role, '')) = 'owner' or lower(coalesce(old.role, '')) = 'owner' then
      raise exception 'Seul le support peut modifier le propriétaire de l''entreprise.' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists proteger_profil on profils;
create trigger proteger_profil
  before insert or update on profils
  for each row execute function public.proteger_profil();

-- ------------------------------------------------------------
-- 2. membres_entreprise
-- ------------------------------------------------------------

drop policy if exists membres_entreprise_select on membres_entreprise;
drop policy if exists membres_entreprise_insert on membres_entreprise;
drop policy if exists membres_entreprise_update on membres_entreprise;

create policy membres_entreprise_select on membres_entreprise
  for select to authenticated
  using (entreprise_id = public.mon_entreprise_id() or public.est_super_admin());

-- Les membres sont normalement ajoutés par l'Edge Function d'invitation
-- (service role). Côté navigateur : owner/admin de l'entreprise, jamais "owner".
create policy membres_entreprise_insert on membres_entreprise
  for insert to authenticated
  with check (
    public.est_super_admin()
    or (
      entreprise_id = public.mon_entreprise_id()
      and public.est_admin_entreprise()
      and lower(coalesce(role, '')) <> 'owner'
    )
  );

-- owner/admin gèrent les membres de leur entreprise ; un admin ne peut ni
-- toucher au propriétaire ni nommer quelqu'un propriétaire.
create policy membres_entreprise_update on membres_entreprise
  for update to authenticated
  using (
    public.est_super_admin()
    or (
      entreprise_id = public.mon_entreprise_id()
      and public.est_admin_entreprise()
      and (lower(coalesce(role, '')) <> 'owner' or public.mon_role_entreprise() = 'owner')
    )
  )
  with check (
    public.est_super_admin()
    or (
      entreprise_id = public.mon_entreprise_id()
      and public.est_admin_entreprise()
      and (lower(coalesce(role, '')) <> 'owner' or public.mon_role_entreprise() = 'owner')
    )
  );

-- ------------------------------------------------------------
-- 3. entreprises : l'abonnement n'est modifiable que par le super admin
-- ------------------------------------------------------------

create or replace function public.proteger_entreprise()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  -- Champs que l'owner/admin peut modifier depuis la page Paramètres
  champs_libres text[] := array['nom', 'telephone', 'adresse', 'description', 'logo_url', 'updated_at'];
  avant jsonb;
  apres jsonb;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if public.est_super_admin() then
    return new;
  end if;

  avant := to_jsonb(old) - champs_libres;
  apres := to_jsonb(new) - champs_libres;

  -- Seul changement autorisé sur l'abonnement : fin d'essai constatée
  -- par l'application (essai → expire).
  if lower(coalesce(old.statut_abonnement, '')) = 'essai'
     and lower(coalesce(new.statut_abonnement, '')) = 'expire'
     and old.date_fin_abonnement is not null
     and old.date_fin_abonnement < now() then
    avant := avant - 'statut_abonnement';
    apres := apres - 'statut_abonnement';
  end if;

  if avant is distinct from apres then
    raise exception 'Seul le support peut modifier l''abonnement de l''entreprise.' using errcode = '42501';
  end if;

  if (to_jsonb(old) -> 'nom', to_jsonb(old) -> 'telephone', to_jsonb(old) -> 'adresse',
      to_jsonb(old) -> 'description', to_jsonb(old) -> 'logo_url')
     is distinct from
     (to_jsonb(new) -> 'nom', to_jsonb(new) -> 'telephone', to_jsonb(new) -> 'adresse',
      to_jsonb(new) -> 'description', to_jsonb(new) -> 'logo_url')
     and not public.est_admin_entreprise() then
    raise exception 'Seuls le propriétaire et les admins peuvent modifier l''entreprise.' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists proteger_entreprise on entreprises;
create trigger proteger_entreprise
  before update on entreprises
  for each row execute function public.proteger_entreprise();

-- ------------------------------------------------------------
-- 4. invitations_entreprise : l'invité ne peut plus modifier son invitation
-- ------------------------------------------------------------
-- L'acceptation passe par l'Edge Function finalize-invitation-acceptance
-- (service role), qui n'a pas besoin de cette règle.

drop policy if exists invitations_update_by_email on invitations_entreprise;

-- ------------------------------------------------------------
-- 5. commandes : plus de lecture publique de toutes les commandes
-- ------------------------------------------------------------

drop policy if exists "Lecture publique par numero_commande" on commandes;
drop policy if exists insert_commande_public on commandes;

-- Suivi d'une commande par son numéro, sans compte : renvoie UNE commande,
-- avec le téléphone masqué et sans l'adresse de livraison.
create or replace function public.suivre_commande(p_numero text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', c.id,
    'numero_commande', c.numero_commande,
    'statut', c.statut,
    'total', c.total,
    'frais_livraison', c.frais_livraison,
    'livraison_incluse', c.livraison_incluse,
    'client_nom', c.client_nom,
    'client_telephone',
      case
        when length(coalesce(c.client_telephone, '')) > 4
          then repeat('•', length(c.client_telephone) - 2) || right(c.client_telephone, 2)
        else c.client_telephone
      end,
    'client_adresse', null,
    'notes', null,
    'lignes', c.lignes,
    'created_at', c.created_at,
    'boutiques', jsonb_build_object(
      'id', b.id,
      'slug', b.slug,
      'nom_boutique', b.nom_boutique,
      'couleur_principale', b.couleur_principale
    )
  )
  from commandes c
  left join boutiques b on b.id = c.boutique_id
  where c.numero_commande = upper(trim(p_numero))
  limit 1
$$;

revoke all on function public.suivre_commande(text) from public;
grant execute on function public.suivre_commande(text) to anon, authenticated;

-- ------------------------------------------------------------
-- 6. Vues
-- ------------------------------------------------------------
-- security_invoker : la vue applique la RLS de l'utilisateur qui la lit
-- (chaque entreprise ne voit que ses propres ventes et son bilan).

alter view public.ventes_details set (security_invoker = true);
alter view public.bilan_entreprise set (security_invoker = true);

-- Vue d'administration SaaS : plus accessible directement, uniquement via
-- une fonction réservée au super admin.
revoke all on public.entreprises_saas_overview from anon, authenticated;

create or replace function public.admin_entreprises_overview()
returns setof public.entreprises_saas_overview
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.est_super_admin() then
    raise exception 'Accès réservé au super admin.' using errcode = '42501';
  end if;

  return query select * from public.entreprises_saas_overview;
end;
$$;

revoke all on function public.admin_entreprises_overview() from public, anon;
grant execute on function public.admin_entreprises_overview() to authenticated;

-- ------------------------------------------------------------
-- 7. supprimer_vente : remet le stock aussi quand un vendeur supprime
-- ------------------------------------------------------------
-- SECURITY DEFINER : la fonction contourne la RLS des produits (réservée aux
-- owner/admin), mais elle vérifie elle-même que la vente appartient à
-- l'entreprise de l'utilisateur connecté (comme la règle ventes_delete).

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

revoke all on function public.supprimer_vente(ventes.id%type) from public, anon;
grant execute on function public.supprimer_vente(ventes.id%type) to authenticated;

-- ------------------------------------------------------------
-- 8. Produits de la boutique publique
-- ------------------------------------------------------------
-- La RLS des produits les réserve aux membres de l'entreprise : un visiteur
-- sans compte ne pouvait donc pas les lire via boutique_produits → produits.
-- Cette fonction ne renvoie que les champs utiles à la boutique, avec le prix
-- de vente affiché (jamais le prix d'achat seul).

create or replace function public.produits_boutique_publique(p_boutique_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'nom', p.nom,
      'reference', p.reference,
      'prixUnitaire', coalesce(nullif(bp.prix_vente, 0), p."prixUnitaire"),
      'stock', p.stock,
      'image_url', p.image_url
    )
    order by bp.ordre
  ), '[]'::jsonb)
  from boutique_produits bp
  join boutiques b on b.id = bp.boutique_id
  join produits p on p.id = bp.produit_id and p.entreprise_id = b.entreprise_id
  where bp.boutique_id = p_boutique_id
    and (b.actif = true or b.entreprise_id = public.mon_entreprise_id())
$$;

revoke all on function public.produits_boutique_publique(uuid) from public;
grant execute on function public.produits_boutique_publique(uuid) to anon, authenticated;
