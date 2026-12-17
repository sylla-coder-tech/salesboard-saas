-- ============================================================
-- Boutique : description, catégorie et prix barré (promotion)
-- À exécuter dans Supabase : Dashboard → SQL Editor → New Query → coller et Run
-- À exécuter AVANT de fusionner la branche claude/boutique-ameliorations.
-- ============================================================

-- 1. Description et catégorie du produit (page Produits)
alter table public.produits add column if not exists description text;
alter table public.produits add column if not exists categorie text;

alter table public.produits drop constraint if exists produits_description_longueur;
alter table public.produits
  add constraint produits_description_longueur check (char_length(description) <= 2000);

-- 2. Prix barré dans la boutique (prix "avant promo", affiché barré)
alter table public.boutique_produits add column if not exists prix_barre numeric(12, 2);

alter table public.boutique_produits drop constraint if exists boutique_produits_prix_barre_positif;
alter table public.boutique_produits
  add constraint boutique_produits_prix_barre_positif check (prix_barre is null or prix_barre > 0);

-- 3. Boutique publique : renvoie aussi ces informations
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
      'image_url', p.image_url,
      'images', to_jsonb(coalesce(p.images, '{}'::text[])),
      'description', p.description,
      'categorie', nullif(trim(p.categorie), ''),
      'prix_barre', bp.prix_barre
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
