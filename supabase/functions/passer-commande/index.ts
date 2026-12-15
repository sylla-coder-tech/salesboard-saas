import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders })
}

/**
 * Génère un numéro de commande unique format CMD-YYYY-NNNN
 * Cherche le dernier numéro de l'année en cours et incrémente.
 * Ex : CMD-2024-0001, CMD-2024-0042, CMD-2025-0001
 */
async function genererNumeroCommande(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  entrepriseId: string
): Promise<string> {
  const annee = new Date().getFullYear().toString()
  const prefixe = `CMD-${annee}-`

  // Cherche le numéro le plus élevé de l'année pour cette entreprise
  const { data } = await supabase
    .from('commandes')
    .select('numero_commande')
    .eq('entreprise_id', entrepriseId)
    .like('numero_commande', `${prefixe}%`)
    .order('numero_commande', { ascending: false })
    .limit(1)
    .maybeSingle()

  let sequence = 1
  if (data?.numero_commande) {
    // Extrait la partie numérique : "CMD-2024-0042" → 42
    const partie = data.numero_commande.replace(prefixe, '')
    const dernier = parseInt(partie, 10)
    if (!isNaN(dernier)) sequence = dernier + 1
  }

  // Formate sur 4 chiffres minimum : 1 → "0001", 100 → "0100"
  const sequenceStr = sequence.toString().padStart(4, '0')
  return `${prefixe}${sequenceStr}`
}

const MAX_LIGNES = 50
const MAX_QUANTITE = 1000

function texte(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const {
      boutique_id,
      client_nom,
      client_telephone,
      client_adresse,
      lignes,
      notes,
    } = await req.json()

    // Validation basique
    if (!boutique_id || !client_nom || !client_telephone || !Array.isArray(lignes) || !lignes.length) {
      return jsonResponse({ error: 'Données manquantes.' }, 400)
    }

    if (lignes.length > MAX_LIGNES) {
      return jsonResponse({ error: 'Trop de produits dans la commande.' }, 400)
    }

    // Regroupe les quantités par produit (le client n'envoie que produit_id + quantite ;
    // nom, prix et total sont TOUJOURS recalculés ici à partir de la base).
    const quantites = new Map<string, number>()
    for (const ligne of lignes) {
      const produitId = String(ligne?.produit_id ?? '')
      const quantite = Number(ligne?.quantite)
      if (!produitId || !Number.isInteger(quantite) || quantite < 1 || quantite > MAX_QUANTITE) {
        return jsonResponse({ error: 'Ligne de commande invalide.' }, 400)
      }
      quantites.set(produitId, (quantites.get(produitId) || 0) + quantite)
    }

    // Utilise la service role key pour bypasser le RLS
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // Vérifie que la boutique existe et est active.
    // L'entreprise est celle de la boutique, jamais celle envoyée par le client.
    const { data: boutique, error: boutiqueError } = await supabase
      .from('boutiques')
      .select('id, actif, entreprise_id, frais_livraison_defaut, livraison_incluse_defaut')
      .eq('id', boutique_id)
      .eq('actif', true)
      .maybeSingle()

    if (boutiqueError || !boutique) {
      return jsonResponse({ error: 'Boutique introuvable ou inactive.' }, 404)
    }

    // Charge les produits réellement publiés dans CETTE boutique
    const { data: produitsBoutique, error: produitsError } = await supabase
      .from('boutique_produits')
      .select('produit_id, prix_vente, produits (id, nom, reference, prixUnitaire, stock)')
      .eq('boutique_id', boutique.id)
      .in('produit_id', [...quantites.keys()])

    if (produitsError) {
      console.error('[passer-commande] produits', produitsError)
      return jsonResponse({ error: 'Impossible de vérifier les produits.' }, 500)
    }

    const parId = new Map(
      (produitsBoutique || []).map((row) => [String(row.produit_id), row])
    )

    const lignesCalculees = []
    for (const [produitId, quantite] of quantites) {
      const row = parId.get(produitId)
      // deno-lint-ignore no-explicit-any
      const produit = row?.produits as any
      if (!row || !produit) {
        return jsonResponse({ error: "Un produit de votre panier n'est plus disponible." }, 400)
      }
      if (Number(produit.stock || 0) < quantite) {
        return jsonResponse(
          { error: `Stock insuffisant pour « ${produit.nom} ».` },
          400
        )
      }
      const prixUnitaire = row.prix_vente ? Number(row.prix_vente) : Number(produit.prixUnitaire || 0)
      lignesCalculees.push({
        produit_id: produit.id,
        nom: produit.nom,
        reference: produit.reference,
        quantite,
        prix_unitaire: prixUnitaire,
        sous_total: prixUnitaire * quantite,
      })
    }

    const sousTotal = lignesCalculees.reduce((s, l) => s + l.sous_total, 0)
    const fraisLivraison = Number(boutique.frais_livraison_defaut || 0)
    const livraisonIncluse = Boolean(boutique.livraison_incluse_defaut)
    const total = livraisonIncluse ? sousTotal : sousTotal + fraisLivraison

    // Insère la commande. En cas de collision sur le numéro (deux commandes
    // simultanées), on régénère un numéro et on réessaie.
    for (let tentative = 0; tentative < 5; tentative++) {
      const numero_commande = await genererNumeroCommande(supabase, boutique.entreprise_id)

      const { data, error } = await supabase
        .from('commandes')
        .insert([{
          entreprise_id: boutique.entreprise_id,
          boutique_id: boutique.id,
          numero_commande,
          client_nom: texte(client_nom, 120),
          client_telephone: texte(client_telephone, 40),
          client_adresse: client_adresse ? texte(client_adresse, 300) : null,
          lignes: lignesCalculees,
          total,
          notes: notes ? texte(notes, 1000) : null,
          frais_livraison: fraisLivraison,
          livraison_incluse: livraisonIncluse,
          statut: 'en_attente',
        }])
        .select()
        .single()

      if (!error) {
        return jsonResponse({ success: true, commande: data })
      }

      if (error.code !== '23505') {
        console.error('[passer-commande] insert', error)
        return jsonResponse({ error: "Impossible d'enregistrer la commande." }, 500)
      }
    }

    return jsonResponse({ error: 'Le service est très sollicité, veuillez réessayer.' }, 503)

  } catch (err) {
    console.error('[passer-commande] unexpected', err)
    return jsonResponse({ error: 'Erreur interne.' }, 500)
  }
})
