import { supabase } from '../../../lib/supabaseClient';
import { appelerInvitation } from '../../../lib/invitationApi';
import { getMyProfile } from '../../auth/services/profileService';

export async function getTeamMembers() {
  const profile = await getMyProfile();

  if (!profile?.entreprise_id) {
    throw new Error("Entreprise introuvable pour l'utilisateur connecté.");
  }

  const { data, error } = await supabase
    .from('membres_entreprise')
    .select(`
      id,
      entreprise_id,
      user_id,
      role,
      statut,
      email,
      date_invitation,
      date_activation,
      profils:user_id (
        id,
        nom_complet
      ),
      entreprises:entreprise_id (
        id,
        nom
      )
    `)
    .eq('entreprise_id', profile.entreprise_id)
    .order('date_activation', { ascending: false });

  if (error) throw error;

  return (data || []).map((member) => {
    const nomComplet = member.profils?.nom_complet;

    // Priorité : nom complet > email du membre > "Invitation en attente"
    const display_name = nomComplet || member.email || 'Invitation en attente';
    const is_pending = !nomComplet;

    return { ...member, display_name, is_pending };
  });
}

export async function inviteTeamMember(payload) {
  const profile = await getMyProfile();
  const { email, role } = payload || {};

  if (!email || !role) {
    throw new Error('Email et rôle sont obligatoires.');
  }

  return appelerInvitation({ entreprise_id: profile.entreprise_id, email, role });
}

export async function updateTeamMember(memberId, payload) {
  // Mise à jour dans membres_entreprise
  const { data, error } = await supabase
    .from('membres_entreprise')
    .update(payload)
    .eq('id', memberId)
    .select()
    .single();

  if (error) throw error;

  // Si le rôle est modifié, synchroniser aussi la table profils
  if (payload.role && data?.user_id) {
    const { error: profileError } = await supabase
      .from('profils')
      .update({ role: payload.role })
      .eq('id', data.user_id);

    if (profileError) throw profileError;
  }

  return data;
}