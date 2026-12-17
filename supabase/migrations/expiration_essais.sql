-- ============================================================
-- Expiration automatique des périodes d'essai (côté serveur)
-- À exécuter dans Supabase : Dashboard → SQL Editor → New Query → coller et Run
-- ============================================================
--
-- Avant : c'était le navigateur de l'utilisateur qui passait son essai en
-- "expire" en ouvrant l'application. Quelqu'un qui bloquait cette requête
-- gardait l'accès gratuit indéfiniment.
--
-- Maintenant : la base expire elle-même les essais terminés, toutes les heures,
-- grâce à pg_cron (planificateur intégré à Supabase).

-- 1. Planificateur de tâches
create extension if not exists pg_cron with schema pg_catalog;

-- 2. Fonction qui expire les essais arrivés à terme
create or replace function public.expirer_essais()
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
  where lower(statut_abonnement) = 'essai'
    and date_fin_abonnement is not null
    and date_fin_abonnement < now();

  get diagnostics v_nombre = row_count;
  return v_nombre;
end;
$$;

-- Réservée au serveur : personne ne peut l'appeler depuis le navigateur.
revoke all on function public.expirer_essais() from public, anon, authenticated;

-- 3. Tâche planifiée : toutes les heures, à la minute 7
--    (remplace la tâche si ce script est relancé)
select cron.unschedule(jobid) from cron.job where jobname = 'expirer-essais';
select cron.schedule('expirer-essais', '7 * * * *', $$select public.expirer_essais()$$);

-- 4. Exécution immédiate : affiche le nombre d'essais expirés maintenant
select public.expirer_essais() as essais_expires_maintenant;
