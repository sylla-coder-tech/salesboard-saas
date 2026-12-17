-- ============================================================
-- Plusieurs photos par produit
-- À exécuter dans Supabase : Dashboard → SQL Editor → New Query → coller et Run
-- À exécuter AVANT de fusionner la branche claude/galerie-photos.
-- ============================================================
--
-- La photo principale reste dans produits.image_url (grille, ventes, aperçus
-- de partage inchangés). Les photos supplémentaires sont dans produits.images,
-- dans l'ordre d'affichage.

alter table public.produits
  add column if not exists images text[] not null default '{}';

-- Limite raisonnable : 7 photos supplémentaires (8 au total avec la principale)
alter table public.produits
  drop constraint if exists produits_images_max;
alter table public.produits
  add constraint produits_images_max check (cardinality(images) <= 7);

-- Boutique publique : renvoie aussi les photos supplémentaires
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
      'images', to_jsonb(coalesce(p.images, '{}'::text[]))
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
