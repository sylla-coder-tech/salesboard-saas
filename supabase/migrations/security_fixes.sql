-- ============================================================
-- Correctifs de sécurité
-- À exécuter dans Supabase : Dashboard → SQL Editor → New Query → coller et Run
-- (de préférence d'abord sur un projet de test)
-- ============================================================

-- ------------------------------------------------------------
-- 1. decrement_stock : vérifier que l'appelant appartient à l'entreprise
-- ------------------------------------------------------------
-- Avant : fonction SECURITY DEFINER sans contrôle, appelable par n'importe qui
-- avec la clé publique (anon) → on pouvait modifier le stock de toute entreprise.

-- Une ancienne version de la fonction existait en production avec les
-- paramètres dans un autre ordre (p_entreprise_id, p_produit_id, p_quantite).
-- Elle n'était pas protégée et créait une ambiguïté avec la nouvelle version
-- ("Could not choose the best candidate function") : on la supprime.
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
    and entreprise_id = p_entreprise_id;

  if not found then
    raise exception 'Produit introuvable (id=%, entreprise=%)', p_produit_id, p_entreprise_id;
  end if;
end;
$$;

-- Seuls les utilisateurs connectés peuvent appeler la fonction.
revoke all on function public.decrement_stock(bigint, uuid, integer) from public;
revoke all on function public.decrement_stock(bigint, uuid, integer) from anon;
grant execute on function public.decrement_stock(bigint, uuid, integer) to authenticated;

-- ------------------------------------------------------------
-- 2. commandes : plus d'insertion publique directe
-- ------------------------------------------------------------
-- Avant : WITH CHECK (true) permettait d'insérer n'importe quelle commande
-- (prix, total, entreprise) directement via l'API REST, sans passer par
-- l'Edge Function. Les commandes publiques passent désormais UNIQUEMENT par
-- la fonction passer-commande, qui recalcule les prix côté serveur.

drop policy if exists "Clients peuvent passer commande" on commandes;
