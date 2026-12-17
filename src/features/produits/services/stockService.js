import { supabase } from '../../../lib/supabaseClient';
import { getMyProfile } from '../../auth/services/profileService';

export async function getMouvementsStock() {
  const profile = await getMyProfile();

  const { data, error } = await supabase
    .from('mouvements_stock')
    .select(`
      *,
      produits (
        id,
        nom,
        reference
      )
    `)
    .eq('entreprise_id', profile.entreprise_id)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data;
}

/**
 * Enregistre un mouvement de stock en une seule opération côté base :
 * met à jour le stock du produit et garde le stock avant / après.
 */
export async function addMouvementStock(payload) {
  const { data, error } = await supabase.rpc('ajouter_mouvement_stock', {
    p_produit_id: Number(payload.produit_id),
    p_type: payload.type_mouvement,
    p_quantite: Number(payload.quantite || 0),
    p_note: payload.note || null,
  });

  if (error) throw error;
  return data;
}
