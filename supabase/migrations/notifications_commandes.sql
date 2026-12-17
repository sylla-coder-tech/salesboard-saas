-- ============================================================
-- Notifications des commandes : compteur de commandes non lues
-- À exécuter dans Supabase : Dashboard → SQL Editor → New Query → coller et Run
-- À exécuter AVANT de fusionner la branche claude/notifications-commandes.
-- ============================================================
--
-- Une commande est "non lue" (lue = false) jusqu'à ce qu'un membre de
-- l'entreprise l'ouvre ou change son statut. Le nombre de commandes non lues
-- s'affiche en badge dans l'application, comme les messages sur WhatsApp.

-- 1. Colonne "lue" : les nouvelles commandes arrivent non lues
alter table public.commandes
  add column if not exists lue boolean;

-- Les commandes déjà reçues sont considérées comme lues (le compteur démarre
-- à zéro) ; seules les prochaines commandes seront comptées.
update public.commandes set lue = true where lue is null;

alter table public.commandes alter column lue set default false;
alter table public.commandes alter column lue set not null;

-- Compter rapidement les commandes non lues d'une entreprise
create index if not exists idx_commandes_non_lues
  on public.commandes (entreprise_id)
  where lue = false;

-- 2. Temps réel : l'application est prévenue dès qu'une commande arrive.
--    (Les règles RLS s'appliquent : chacun ne reçoit que les commandes de
--    son entreprise.)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'commandes'
  ) then
    alter publication supabase_realtime add table public.commandes;
  end if;
end $$;
