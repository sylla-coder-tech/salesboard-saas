import { supabase } from '../../../lib/supabaseClient';
import { getMyProfile } from '../../auth/services/profileService';

/**
 * Génère un slug à partir d'un nom d'entreprise
 * "Mon Entreprise SARL" → "mon-entreprise-sarl"
 */
export function generateSlug(nom) {
  return nom
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // supprime les accents
    .replace(/[^a-z0-9\s-]/g, '')   // garde lettres, chiffres, espaces, tirets
    .trim()
    .replace(/\s+/g, '-')            // espaces → tirets
    .replace(/-+/g, '-');            // tirets multiples → un seul
}

// ─── BOUTIQUE ──────────────────────────────────────────────────────────────

/**
 * Récupère la boutique de l'entreprise connectée (ou null si inexistante)
 */
export async function getMyBoutique() {
  const profile = await getMyProfile();

  const { data, error } = await supabase
    .from('boutiques')
    .select('*')
    .eq('entreprise_id', profile.entreprise_id)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * Crée la boutique pour l'entreprise connectée
 */
export async function createBoutique(payload) {
  const profile = await getMyProfile();

  // Récupère le nom de l'entreprise pour générer le slug
  const { data: entreprise, error: entrepriseError } = await supabase
    .from('entreprises')
    .select('nom')
    .eq('id', profile.entreprise_id)
    .single();

  if (entrepriseError) throw entrepriseError;

  const baseSlug = generateSlug(payload.slug || entreprise.nom);

  // Vérifie l'unicité du slug, ajoute un suffixe si nécessaire
  let slug = baseSlug;
  let suffix = 1;
  while (true) {
    const { data: existing } = await supabase
      .from('boutiques')
      .select('id')
      .eq('slug', slug)
      .maybeSingle();

    if (!existing) break;
    slug = `${baseSlug}-${suffix}`;
    suffix++;
  }

  const { data, error } = await supabase
    .from('boutiques')
    .insert([{
      entreprise_id: profile.entreprise_id,
      slug,
      actif: false,
      nom_boutique: payload.nom_boutique || entreprise.nom,
      description: payload.description || null,
      slogan: payload.slogan || null,
      couleur_principale: payload.couleur_principale || '#3b82f6',
      couleur_secondaire: payload.couleur_secondaire || null,
      logo_url: payload.logo_url || null,
      banniere_url: payload.banniere_url || null,
      telephone_whatsapp: payload.telephone_whatsapp || null,
      frais_livraison_defaut: Number(payload.frais_livraison_defaut) || 0,
      livraison_incluse_defaut: Boolean(payload.livraison_incluse_defaut) || false,
    }])
    .select()
    .single();

  if (error) throw error;
  return data;
}

// ─── UPLOAD IMAGES BOUTIQUE ──────────────────────────────────────────────

/**
 * Upload le logo de la boutique dans Supabase Storage
 */
export async function uploadBoutiqueLogo(file, entrepriseId) {
  const ext = file.name.split('.').pop();
  const path = `boutiques/${entrepriseId}/logo-${Date.now()}.${ext}`;

  const { error } = await supabase.storage
    .from('produits-images')
    .upload(path, file, { upsert: true });

  if (error) throw error;
  return supabase.storage.from('produits-images').getPublicUrl(path).data.publicUrl;
}

/**
 * Upload la bannière de la boutique dans Supabase Storage
 */
export async function uploadBoutiqueBanniere(file, entrepriseId) {
  const ext = file.name.split('.').pop();
  const path = `boutiques/${entrepriseId}/banniere-${Date.now()}.${ext}`;

  const { error } = await supabase.storage
    .from('produits-images')
    .upload(path, file, { upsert: true });

  if (error) throw error;
  return supabase.storage.from('produits-images').getPublicUrl(path).data.publicUrl;
}

/**
 * Met à jour les paramètres de la boutique
 */
export async function updateBoutique(boutiqueId, payload) {
  const profile = await getMyProfile();

  const updateData = {};
  if (payload.nom_boutique !== undefined) updateData.nom_boutique = payload.nom_boutique;
  if (payload.description !== undefined) updateData.description = payload.description;
  if (payload.slogan !== undefined) updateData.slogan = payload.slogan;
  if (payload.couleur_principale !== undefined) updateData.couleur_principale = payload.couleur_principale;
  if (payload.couleur_secondaire !== undefined) updateData.couleur_secondaire = payload.couleur_secondaire;
  if (payload.logo_url !== undefined) updateData.logo_url = payload.logo_url;
  if (payload.banniere_url !== undefined) updateData.banniere_url = payload.banniere_url;
  if (payload.actif !== undefined) updateData.actif = payload.actif;
  if (payload.telephone_whatsapp !== undefined) updateData.telephone_whatsapp = payload.telephone_whatsapp || null;
  if (payload.frais_livraison_defaut !== undefined) updateData.frais_livraison_defaut = Number(payload.frais_livraison_defaut) || 0;
  if (payload.livraison_incluse_defaut !== undefined) updateData.livraison_incluse_defaut = Boolean(payload.livraison_incluse_defaut);
  updateData.updated_at = new Date().toISOString();

  const { data, error } = await supabase
    .from('boutiques')
    .update(updateData)
    .eq('id', boutiqueId)
    .eq('entreprise_id', profile.entreprise_id)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Active ou désactive la boutique
 */
export async function toggleBoutique(boutiqueId, actif) {
  return updateBoutique(boutiqueId, { actif });
}

// ─── PRODUITS BOUTIQUE ────────────────────────────────────────────────────

/**
 * Récupère les produits sélectionnés pour la boutique
 */
export async function getBoutiqueProduits(boutiqueId) {
  const { data, error } = await supabase
    .from('boutique_produits')
    .select(`
      id,
      ordre,
      produit_id,
      prix_vente,
      prix_barre,
      produits (
        id, nom, reference, prixUnitaire, stock, image_url
      )
    `)
    .eq('boutique_id', boutiqueId)
    .order('ordre', { ascending: true });

  if (error) throw error;
  return (data || []).map((row) => ({
    ...row.produits,
    boutique_produit_id: row.id,
    ordre: row.ordre,
    prix_vente: row.prix_vente, // prix personnalisé ou null
    prix_barre: row.prix_barre, // prix "avant promo" affiché barré, ou null
  }));
}

/**
 * Ajoute un produit à la boutique avec un prix de vente optionnel
 */
export async function addProduitBoutique(boutiqueId, produitId, entrepriseId, prixVente = null) {
  const { data, error } = await supabase
    .from('boutique_produits')
    .insert([{
      boutique_id: boutiqueId,
      produit_id: produitId,
      entreprise_id: entrepriseId,
      prix_vente: prixVente ? Number(prixVente) : null,
    }])
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Met à jour le prix de vente d'un produit en boutique
 */
export async function updatePrixVenteBoutique(boutiqueId, produitId, prixVente, prixBarre) {
  const updateData = { prix_vente: prixVente ? Number(prixVente) : null };
  // Prix barré (promotion) : n'est modifié que s'il est fourni
  if (prixBarre !== undefined) updateData.prix_barre = prixBarre ? Number(prixBarre) : null;

  const { error } = await supabase
    .from('boutique_produits')
    .update(updateData)
    .eq('boutique_id', boutiqueId)
    .eq('produit_id', produitId);

  if (error) throw error;
  return true;
}

/**
 * Publication d'un produit depuis le formulaire Produits :
 * publie (ou met à jour) le produit dans la boutique avec son prix public et
 * son prix avant promo, ou le retire. Sans boutique, ne fait rien.
 */
export async function enregistrerPublicationProduit(boutique, produitId, { publie, prixVente, prixBarre }) {
  if (!boutique?.id || !produitId) return;

  if (!publie) {
    await removeProduitBoutique(boutique.id, produitId);
    return;
  }

  const { error } = await supabase
    .from('boutique_produits')
    .upsert(
      {
        boutique_id: boutique.id,
        produit_id: produitId,
        entreprise_id: boutique.entreprise_id,
        prix_vente: prixVente ? Number(prixVente) : null,
        prix_barre: prixBarre ? Number(prixBarre) : null,
      },
      { onConflict: 'boutique_id,produit_id' }
    );

  if (error) throw error;
}

/**
 * Retire un produit de la boutique
 */
export async function removeProduitBoutique(boutiqueId, produitId) {
  const { error } = await supabase
    .from('boutique_produits')
    .delete()
    .eq('boutique_id', boutiqueId)
    .eq('produit_id', produitId);

  if (error) throw error;
  return true;
}

// ─── ACCÈS PUBLIC (sans auth) ─────────────────────────────────────────────

/**
 * Charge une boutique publique par son slug (sans auth)
 */
export async function getBoutiquePublique(slug) {
  const { data: boutique, error } = await supabase
    .from('boutiques')
    .select(`
      id, slug, nom_boutique, description, couleur_principale, banniere_url, actif, entreprise_id,
      telephone_whatsapp, frais_livraison_defaut, livraison_incluse_defaut,
      entreprises (id, nom, logo_url)
    `)
    .eq('slug', slug)
    .eq('actif', true)
    .maybeSingle();

  if (error) throw error;
  return boutique;
}

/**
 * Charge les produits publics d'une boutique (stock > 0 uniquement)
 */
export async function getProduitsBoutiquePublique(boutiqueId) {
  // Fonction SQL dédiée : accessible sans compte, ne renvoie que les champs
  // utiles à la boutique (voir supabase/migrations/securite_rls.sql).
  const { data, error } = await supabase.rpc('produits_boutique_publique', {
    p_boutique_id: boutiqueId,
  });

  if (error) throw error;

  return (data || []).filter((p) => p && Number(p.stock || 0) > 0);
}

// ─── COMMANDES ────────────────────────────────────────────────────────────

/**
 * Passe une commande via Edge Function (sans auth requise)
 */
export async function passerCommande(payload) {
  const { data, error } = await supabase.functions.invoke('passer-commande', {
    // Les prix, le total et les frais de livraison sont recalculés côté serveur :
    // on n'envoie que les produits et quantités.
    body: {
      boutique_id:      payload.boutique_id,
      client_nom:       payload.client_nom,
      client_telephone: payload.client_telephone,
      client_adresse:   payload.client_adresse || null,
      lignes: (payload.lignes || []).map((l) => ({
        produit_id: l.produit_id,
        quantite:   l.quantite,
      })),
      notes:            payload.notes || null,
    },
  });

  if (error) throw new Error(error.message || 'Erreur lors de la commande.');
  if (data?.error) throw new Error(data.error);

  return data?.commande; // contient numero_commande
}

/**
 * Récupère une commande publique par son numéro (sans auth)
 * Utilisé par la page de suivi /suivi/:numero
 */
export async function getCommandePublique(numeroCommande) {
  // Une seule commande, par son numéro exact, avec le téléphone masqué.
  const { data, error } = await supabase.rpc('suivre_commande', {
    p_numero: String(numeroCommande || '').trim().toUpperCase(),
  });

  if (error) throw error;
  return data || null;
}

/**
 * Récupère toutes les commandes de l'entreprise connectée
 */
export async function getCommandes(filtreStatut = null) {
  const profile = await getMyProfile();

  let query = supabase
    .from('commandes')
    .select('*')
    .eq('entreprise_id', profile.entreprise_id)
    .order('created_at', { ascending: false });

  if (filtreStatut) {
    query = query.eq('statut', filtreStatut);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

// ─── COMMANDES NON LUES (notifications) ──────────────────────────────────

/** Événement envoyé dans l'application quand des commandes sont marquées lues */
export const EVENEMENT_COMMANDES_LUES = 'salesboard:commandes-lues';

function signalerCommandesLues() {
  window.dispatchEvent(new Event(EVENEMENT_COMMANDES_LUES));
}

/** Nombre de commandes non lues de l'entreprise */
export async function compterCommandesNonLues(entrepriseId) {
  if (!entrepriseId) return 0;
  const { count, error } = await supabase
    .from('commandes')
    .select('id', { count: 'exact', head: true })
    .eq('entreprise_id', entrepriseId)
    .eq('lue', false);

  if (error) throw error;
  return count || 0;
}

/** Marque une commande comme lue (ouverte par un membre de l'entreprise) */
export async function marquerCommandeLue(commandeId) {
  const profile = await getMyProfile();
  const { error } = await supabase
    .from('commandes')
    .update({ lue: true })
    .eq('id', commandeId)
    .eq('entreprise_id', profile.entreprise_id)
    .eq('lue', false);

  if (error) throw error;
  signalerCommandesLues();
}

/** Marque toutes les commandes de l'entreprise comme lues */
export async function marquerToutesCommandesLues() {
  const profile = await getMyProfile();
  const { error } = await supabase
    .from('commandes')
    .update({ lue: true })
    .eq('entreprise_id', profile.entreprise_id)
    .eq('lue', false);

  if (error) throw error;
  signalerCommandesLues();
}

/**
 * Met à jour le statut d'une commande.
 * La boutique est un module indépendant : aucune action automatique
 * sur le stock ou la caisse. L'admin gère ces flux manuellement.
 */
export async function updateStatutCommande(commandeId, statut) {
  const profile = await getMyProfile();

  // Vérifie que la commande existe et appartient à l'entreprise
  const { error: fetchError } = await supabase
    .from('commandes')
    .select('id')
    .eq('id', commandeId)
    .eq('entreprise_id', profile.entreprise_id)
    .single();

  if (fetchError) throw fetchError;

  // Met à jour le statut de la commande uniquement
  const { data, error } = await supabase
    .from('commandes')
    .update({ statut, lue: true, updated_at: new Date().toISOString() })
    .eq('id', commandeId)
    .eq('entreprise_id', profile.entreprise_id)
    .select()
    .single();

  if (error) throw error;
  signalerCommandesLues();
  return data;
}

/**
 * Supprime une commande annulée
 */
export async function deleteCommande(commandeId) {
  const profile = await getMyProfile();

  const { error } = await supabase
    .from('commandes')
    .delete()
    .eq('id', commandeId)
    .eq('entreprise_id', profile.entreprise_id);

  if (error) throw error;
  return true;
}


// ─── STATS BOUTIQUE ───────────────────────────────────────────────────────

/**
 * Retourne les stats de commandes pour la boutique :
 * total, en_attente, confirmee, livree, ca_total, ca_mois
 */
export async function getStatsCommandes() {
  const profile = await getMyProfile();

  const { data, error } = await supabase
    .from('commandes')
    .select('statut, total, created_at')
    .eq('entreprise_id', profile.entreprise_id);

  if (error) throw error;

  const commandes = data || [];
  const now = new Date();
  const debutMois = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  const stats = {
    total: commandes.length,
    en_attente: 0,
    confirmee: 0,
    livree: 0,
    annulee: 0,
    ca_total: 0,
    ca_mois: 0,
  };

  for (const c of commandes) {
    if (c.statut === 'en_attente') stats.en_attente++;
    else if (c.statut === 'confirmee') stats.confirmee++;
    else if (c.statut === 'livree') stats.livree++;
    else if (c.statut === 'annulee') stats.annulee++;

    if (c.statut !== 'annulee') {
      stats.ca_total += Number(c.total || 0);
      if (c.created_at >= debutMois) {
        stats.ca_mois += Number(c.total || 0);
      }
    }
  }

  return stats;
}
