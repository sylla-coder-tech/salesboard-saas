import { supabase } from '../../../lib/supabaseClient';
import { getMyProfile } from '../../auth/services/profileService';

function normalizeText(value) {
  return String(value || '').trim();
}

function toNumber(value) {
  return Number(value || 0);
}

async function findOrCreateClientFromSale(profile, payload) {
  const nom = normalizeText(payload.nomClient);
  const prenom = normalizeText(payload.prenomClient);
  const telephone = normalizeText(payload.telephone);
  const adresse = normalizeText(payload.adresse);

  if (!nom) {
    return null;
  }

  let existingClient = null;

  if (telephone) {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .eq('entreprise_id', profile.entreprise_id)
      .eq('telephone', telephone)
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    existingClient = data;
  }

  if (!existingClient) {
    let query = supabase
      .from('clients')
      .select('*')
      .eq('entreprise_id', profile.entreprise_id)
      .eq('nom', nom);

    if (prenom) {
      query = query.eq('prenom', prenom);
    } else {
      query = query.is('prenom', null);
    }

    if (adresse) {
      query = query.eq('adresse', adresse);
    } else {
      query = query.is('adresse', null);
    }

    const { data, error } = await query.limit(1).maybeSingle();

    if (error) throw error;
    existingClient = data;
  }

  if (existingClient) {
    return existingClient;
  }

  const clientPayload = {
    entreprise_id: profile.entreprise_id,
    nom,
    prenom: prenom || null,
    telephone: telephone || null,
    adresse: adresse || null,
    note: 'Client créé automatiquement depuis une vente',
  };

  const { data: newClient, error: createClientError } = await supabase
    .from('clients')
    .insert([clientPayload])
    .select()
    .single();

  if (createClientError) throw createClientError;

  return newClient;
}

function validateLignes(lignes) {
  if (!Array.isArray(lignes) || lignes.length === 0) {
    throw new Error('Ajoutez au moins un produit à la vente.');
  }

  return lignes.map((ligne) => {
    const produit_id = toNumber(ligne.produit_id);
    const quantite = toNumber(ligne.quantite);
    const prix_unitaire = toNumber(ligne.prix_unitaire);

    if (!produit_id) {
      throw new Error('Un produit de la vente est invalide.');
    }

    if (quantite <= 0) {
      throw new Error('La quantité doit être supérieure à 0.');
    }

    if (prix_unitaire <= 0) {
      throw new Error('Le prix de vente doit être supérieur à 0.');
    }

    return {
      produit_id,
      quantite,
      prix_unitaire,
    };
  });
}

export async function getVentes() {
  const profile = await getMyProfile();

  const { data, error } = await supabase
    .from('ventes_details')
    .select('*')
    .eq('entreprise_id', profile.entreprise_id)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

/**
 * Total payé par le client et bénéfice d'une vente.
 * - Livraison payée par le client : elle s'ajoute au total, mais elle est reversée
 *   au livreur, donc le bénéfice = articles − coût d'achat.
 * - Livraison offerte (payée par la boutique) : le client ne paie que les articles,
 *   et la boutique paie le livreur, donc bénéfice = articles − coût d'achat − livraison.
 */
export function calculerTotaux(totalArticles, coutTotalVente, fraisLivraison, payeePar = 'client') {
  const offerte = payeePar === 'moi';
  return {
    totalVente: totalArticles + (offerte ? 0 : fraisLivraison),
    beneficeNet: totalArticles - coutTotalVente - (offerte ? fraisLivraison : 0),
  };
}

export async function addVente(payload) {
  const profile = await getMyProfile();

  const lignes = validateLignes(payload.lignes);

  await findOrCreateClientFromSale(profile, payload);

  const produitIds = [...new Set(lignes.map((ligne) => ligne.produit_id))];

  const { data: produits, error: produitsError } = await supabase
    .from('produits')
    .select('*')
    .eq('entreprise_id', profile.entreprise_id)
    .in('id', produitIds);

  if (produitsError) throw produitsError;

  const produitsMap = new Map((produits || []).map((produit) => [Number(produit.id), produit]));

  const lignesCalculees = lignes.map((ligne) => {
    const produit = produitsMap.get(ligne.produit_id);

    if (!produit) {
      throw new Error(`Produit introuvable pour l'identifiant ${ligne.produit_id}.`);
    }

    const stockActuel = toNumber(produit.stock);
    if (stockActuel < ligne.quantite) {
      throw new Error(`Stock insuffisant pour le produit "${produit.nom}".`);
    }

    const prix_achat_unitaire = toNumber(produit.prixUnitaire || 0);
    const sous_total = ligne.quantite * ligne.prix_unitaire;
    const cout_total = ligne.quantite * prix_achat_unitaire;
    const benefice_ligne = sous_total - cout_total;

    return {
      ...ligne,
      prix_achat_unitaire,
      sous_total,
      cout_total,
      benefice_ligne,
    };
  });

  const totalArticles = lignesCalculees.reduce((sum, ligne) => sum + ligne.sous_total, 0);
  const coutTotalVente = lignesCalculees.reduce((sum, ligne) => sum + ligne.cout_total, 0);
  const quantiteTotale = lignesCalculees.reduce((sum, ligne) => sum + ligne.quantite, 0);
  const fraisLivraison = toNumber(payload.fraisLivraison);
  const { totalVente, beneficeNet } = calculerTotaux(
    totalArticles, coutTotalVente, fraisLivraison, payload.livraisonPayeePar
  );

  const venteData = {
    entreprise_id: profile.entreprise_id,
    produit_id: null,
    prixAchat: totalArticles,
    fraisLivraison,
    benefice: beneficeNet,
    total_articles: totalArticles,
    total_vente: totalVente,
    quantite_totale: quantiteTotale,
    cout_total_vente: coutTotalVente,
    benefice_net: beneficeNet,
    nomClient: normalizeText(payload.nomClient),
    prenomClient: normalizeText(payload.prenomClient) || null,
    telephone: normalizeText(payload.telephone) || null,
    adresse: normalizeText(payload.adresse) || null,
    statut: payload.statut || 'payee',
    dateAchat: payload.dateAchat || new Date().toISOString(),
    imageProduit: null,
  };

  const lignesPayload = lignesCalculees.map((ligne) => ({
    produit_id: ligne.produit_id,
    quantite: ligne.quantite,
    prix_unitaire: ligne.prix_unitaire,
    prix_achat_unitaire: ligne.prix_achat_unitaire,
    sous_total: ligne.sous_total,
    cout_total: ligne.cout_total,
    benefice_ligne: ligne.benefice_ligne,
  }));

  // Une seule fonction SQL enregistre la vente, ses lignes, déduit le stock et
  // crée les mouvements dans une transaction : si une étape échoue, rien n'est
  // enregistré (voir supabase/migrations/ventes_transactionnelles.sql).
  const { data: vente, error: venteError } = await supabase.rpc('creer_vente', {
    p_vente: venteData,
    p_lignes: lignesPayload,
  });

  if (venteError) throw venteError;

  return vente;
}

export async function updateVente(venteId, payload) {
  const profile = await getMyProfile();

  await findOrCreateClientFromSale(profile, payload);

  const { data: venteActuelle, error: venteActuelleError } = await supabase
    .from('ventes')
    .select('total_articles, cout_total_vente')
    .eq('id', venteId)
    .eq('entreprise_id', profile.entreprise_id)
    .single();

  if (venteActuelleError) throw venteActuelleError;

  // On recalcule le total et le bénéfice pour que la vente reste cohérente
  // après modification des frais ou de qui paie la livraison.
  const fraisLivraison = toNumber(payload.fraisLivraison);
  const totaux = {};

  // Anciennes ventes sans total_articles : on ne touche pas aux montants.
  if (venteActuelle.total_articles !== null && venteActuelle.total_articles !== undefined) {
    const { totalVente, beneficeNet } = calculerTotaux(
      toNumber(venteActuelle.total_articles),
      toNumber(venteActuelle.cout_total_vente),
      fraisLivraison,
      payload.livraisonPayeePar
    );
    totaux.total_vente = totalVente;
    totaux.benefice = beneficeNet;
    totaux.benefice_net = beneficeNet;
  }

  const venteData = {
    ...totaux,
    nomClient: normalizeText(payload.nomClient),
    prenomClient: normalizeText(payload.prenomClient) || null,
    telephone: normalizeText(payload.telephone) || null,
    adresse: normalizeText(payload.adresse) || null,
    statut: payload.statut || 'payee',
    dateAchat: payload.dateAchat || null,
    fraisLivraison,
  };

  const { data, error } = await supabase
    .from('ventes')
    .update(venteData)
    .eq('id', venteId)
    .eq('entreprise_id', profile.entreprise_id)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteVente(venteId) {
  // Remise en stock, mouvements et suppression en une seule transaction.
  const { error } = await supabase.rpc('supprimer_vente', { p_vente_id: venteId });

  if (error) throw error;

  return true;
}