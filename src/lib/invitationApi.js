import { supabase } from './supabaseClient';

/* Adresse de l'application : VITE_APP_URL si défini, sinon le site actuel */
export function urlAcceptation() {
  const base = String(import.meta.env.VITE_APP_URL || '').trim().replace(/\/+$/, '');
  return `${/^https?:\/\//.test(base) ? base : window.location.origin}/accept-invitation`;
}

/**
 * Appelle la fonction invite-company-user.
 * mode 'email' (par défaut) : envoie l'email ; mode 'lien' : renvoie un lien à partager.
 * En cas d'erreur, on remonte le vrai message de la fonction (et non
 * « Edge Function returned a non-2xx status code »).
 */
export async function appelerInvitation({ entreprise_id, email, role, mode = 'email' }) {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) throw sessionError;
  if (!session?.access_token) throw new Error('Session utilisateur introuvable.');

  const { data, error } = await supabase.functions.invoke('invite-company-user', {
    body: { entreprise_id, email, role, mode, redirectTo: urlAcceptation() },
    headers: { Authorization: `Bearer ${session.access_token}` },
  });

  if (error) {
    let detail = null;
    try {
      detail = await error.context?.json?.();
    } catch {
      detail = null;
    }
    throw new Error(detail?.message || error.message || "Erreur lors de l'invitation.");
  }

  if (data?.error && !data?.invitation_saved) {
    throw new Error(data.message || data.error);
  }

  return data;
}
