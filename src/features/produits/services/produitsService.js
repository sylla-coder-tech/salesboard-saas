import { supabase } from '../../../lib/supabaseClient';
import { getMyProfile } from '../../auth/services/profileService';

export async function getProduits() {
  const profile = await getMyProfile();

  const { data, error } = await supabase
    .from('produits')
    .select('*')
    .eq('entreprise_id', profile.entreprise_id)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data;
}

export const MAX_PHOTOS_PRODUIT = 8;
const TAILLE_MAX_PX = 1600;

/**
 * Réduit une photo avant envoi (1600 px max, JPEG 85 %) : une photo de
 * téléphone de 4 Mo passe à ~300 Ko, la boutique se charge bien plus vite.
 * En cas de souci (format non pris en charge…), on envoie le fichier d'origine.
 */
export async function compresserImage(file) {
  if (!file?.type?.startsWith('image/') || file.type === 'image/gif') return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const ratio = Math.min(1, TAILLE_MAX_PX / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * ratio);
    canvas.height = Math.round(bitmap.height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

async function uploadProduitImage(file, entrepriseId) {
  if (!file) return null;

  const fichier = await compresserImage(file);
  const fileExt = fichier.name.split('.').pop();
  const fileName = `${entrepriseId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
  const filePath = `produits/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from('produits-images')
    .upload(filePath, fichier, { upsert: false, contentType: fichier.type });

  if (uploadError) throw uploadError;

  const { data } = supabase.storage
    .from('produits-images')
    .getPublicUrl(filePath);

  return data.publicUrl;
}

/**
 * photos : liste ordonnée de { url } (déjà en ligne) ou { file } (à envoyer).
 * La première est la photo principale (image_url), les suivantes vont dans images.
 */
async function preparerPhotos(photos, entrepriseId) {
  const liste = (photos || []).slice(0, MAX_PHOTOS_PRODUIT);
  const urls = await Promise.all(
    liste.map((photo) => (photo.file ? uploadProduitImage(photo.file, entrepriseId) : photo.url))
  );
  const propres = urls.filter(Boolean);
  return { image_url: propres[0] || null, images: propres.slice(1) };
}

export async function addProduit(payload) {
  const profile = await getMyProfile();

  const photos = await preparerPhotos(payload.photos, profile.entreprise_id);

  const produitData = {
    entreprise_id: profile.entreprise_id,
    reference: payload.reference,
    nom: payload.nom,
    prixUnitaire: Number(payload.prixUnitaire || 0),
    stock: Number(payload.stock || 0),
    description: String(payload.description || '').trim() || null,
    categorie: String(payload.categorie || '').trim() || null,
    ...photos,
  };

  const { data, error } = await supabase
    .from('produits')
    .insert([produitData])
    .select()
    .single();

  if (error) throw error;

  // Historique : le stock de départ apparaît comme une première entrée
  if (Number(data?.stock) > 0) {
    await supabase
      .from('mouvements_stock')
      .insert([{
        entreprise_id: profile.entreprise_id,
        produit_id: data.id,
        type_mouvement: 'entree',
        quantite: Number(data.stock),
        note: 'Stock initial',
        stock_avant: 0,
        stock_apres: Number(data.stock),
      }])
      .then(({ error: mouvementError }) => {
        if (mouvementError) console.warn('Historique du stock initial non enregistré :', mouvementError.message);
      });
  }

  return data;
}

export async function updateProduit(produitId, payload) {
  const profile = await getMyProfile();

  const photos = await preparerPhotos(payload.photos, profile.entreprise_id);

  const produitData = {
    reference: payload.reference,
    nom: payload.nom,
    prixUnitaire: Number(payload.prixUnitaire || 0),
    stock: Number(payload.stock || 0),
    description: String(payload.description || '').trim() || null,
    categorie: String(payload.categorie || '').trim() || null,
    ...photos,
  };

  const { data, error } = await supabase
    .from('produits')
    .update(produitData)
    .eq('id', produitId)
    .eq('entreprise_id', profile.entreprise_id)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteProduit(produitId) {
  const profile = await getMyProfile();

  const { error } = await supabase
    .from('produits')
    .delete()
    .eq('id', produitId)
    .eq('entreprise_id', profile.entreprise_id);

  if (error) throw error;
  return true;
}