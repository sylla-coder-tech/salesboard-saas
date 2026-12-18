import { supabase } from '../../../lib/supabaseClient';
import { getMyProfile } from '../../auth/services/profileService';

const JOUR_MS = 24 * 60 * 60 * 1000;

function debutJour(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function finJour(d) { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; }

/**
 * Période analysée et période précédente de même durée (pour comparer).
 * period : today | 7days | 30days | month | lastmonth | year | custom
 * Pour custom, debut / fin au format AAAA-MM-JJ.
 */
export function getPeriodes(period, debut, fin) {
  const now = new Date();
  let start; let end = finJour(now); let prevStart; let prevEnd;

  if (period === 'today') {
    start = debutJour(now);
  } else if (period === '7days') {
    start = debutJour(new Date(now.getTime() - 6 * JOUR_MS));
  } else if (period === 'month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
    prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    prevEnd = finJour(new Date(now.getFullYear(), now.getMonth() - 1, Math.min(now.getDate(), new Date(now.getFullYear(), now.getMonth(), 0).getDate())));
  } else if (period === 'lastmonth') {
    start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    end = finJour(new Date(now.getFullYear(), now.getMonth(), 0));
    prevStart = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    prevEnd = finJour(new Date(now.getFullYear(), now.getMonth() - 1, 0));
  } else if (period === 'year') {
    start = new Date(now.getFullYear(), 0, 1);
    prevStart = new Date(now.getFullYear() - 1, 0, 1);
    prevEnd = finJour(new Date(now.getFullYear() - 1, now.getMonth(), now.getDate()));
  } else if (period === 'custom' && debut && fin) {
    start = debutJour(new Date(`${debut}T00:00:00`));
    end = finJour(new Date(`${fin}T00:00:00`));
    if (end < start) [start, end] = [debutJour(end), finJour(start)];
  } else {
    start = debutJour(new Date(now.getTime() - 29 * JOUR_MS));
  }

  if (!prevStart) {
    const duree = end.getTime() - start.getTime();
    prevEnd = new Date(start.getTime() - 1);
    prevStart = new Date(prevEnd.getTime() - duree);
  }

  return {
    start: start.toISOString(), end: end.toISOString(),
    prevStart: prevStart.toISOString(), prevEnd: prevEnd.toISOString(),
  };
}

/* Supabase renvoie au plus 1 000 lignes par requête : on lit toutes les pages */
async function toutLire(construire, taille = 1000) {
  const lignes = [];
  for (let debut = 0; ; debut += taille) {
    const { data, error } = await construire().range(debut, debut + taille - 1);
    if (error) throw error;
    lignes.push(...(data || []));
    if (!data || data.length < taille) break;
  }
  return lignes;
}

function toNumber(value) {
  return Number(value || 0);
}

function sumField(rows, field) {
  return (rows || []).reduce((sum, row) => sum + toNumber(row?.[field]), 0);
}

function groupSalesRows(rows = []) {
  const map = new Map();

  for (const row of rows) {
    const venteId = row.id;

    if (!map.has(venteId)) {
      map.set(venteId, {
        id: row.id,
        entreprise_id: row.entreprise_id,
        nomClient: row.nomClient,
        prenomClient: row.prenomClient,
        telephone: row.telephone,
        adresse: row.adresse,
        statut: row.statut,
        dateAchat: row.dateAchat,
        created_at: row.created_at,
        fraisLivraison: toNumber(row.fraisLivraison),
        benefice: toNumber(row.benefice_net ?? row.benefice),
        total_articles: toNumber(row.total_articles),
        total_vente: toNumber(row.total_vente),
        cout_total_vente: toNumber(row.cout_total_vente),
        quantite_totale: toNumber(row.quantite_totale ?? row.quantite ?? 1),
        lignes: [],
      });
    }

    const vente = map.get(venteId);

    vente.lignes.push({
      produit_id: row.produit_id,
      nomProduit: row.nomProduit || 'Produit',
      referenceProduit: row.referenceProduit || '-',
      prixUnitaire: toNumber(row.prixUnitaire),
      quantite: toNumber(row.quantite || 1),
      prix_unitaire: toNumber(row.prix_unitaire),
      prix_achat_unitaire: toNumber(row.prix_achat_unitaire),
      sous_total: toNumber(row.sous_total),
      cout_total: toNumber(row.cout_total),
      benefice_ligne: toNumber(row.benefice_ligne),
    });
  }

  return Array.from(map.values()).sort(
    (a, b) => new Date(b.created_at || b.dateAchat) - new Date(a.created_at || a.dateAchat)
  );
}

function buildTopProduits(ventes = []) {
  const statsMap = new Map();

  ventes.forEach((vente) => {
    (vente.lignes || []).forEach((ligne) => {
      const produitId = ligne.produit_id || 'inconnu';
      const produitNom = ligne.nomProduit || 'Produit inconnu';
      const reference = ligne.referenceProduit || '-';
      const quantite = toNumber(ligne.quantite);
      const sousTotal = toNumber(ligne.sous_total);
      const coutTotal = toNumber(ligne.cout_total);
      const beneficeLigne = toNumber(ligne.benefice_ligne);

      if (!statsMap.has(produitId)) {
        statsMap.set(produitId, {
          produit_id: produitId,
          nom: produitNom,
          reference,
          nombre_ventes: 0,
          quantite_vendue: 0,
          chiffre_affaires: 0,
          cout_total: 0,
          caisse_generee: 0,
        });
      }

      const current = statsMap.get(produitId);
      current.nombre_ventes += 1;
      current.quantite_vendue += quantite;
      current.chiffre_affaires += sousTotal;
      current.cout_total += coutTotal;
      current.caisse_generee += beneficeLigne;
    });
  });

  return Array.from(statsMap.values()).sort((a, b) => {
    if (b.quantite_vendue !== a.quantite_vendue) {
      return b.quantite_vendue - a.quantite_vendue;
    }
    return b.chiffre_affaires - a.chiffre_affaires;
  });
}

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

function cleDate(valeur, parMois) {
  const d = new Date(valeur);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return parMois ? `${d.getFullYear()}-${m}` : `${d.getFullYear()}-${m}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Évolution sur la période : un point par jour (ou par mois au-delà de 62 jours),
 * dans l'ordre chronologique, y compris les jours sans activité.
 */
function buildSeries(start, end, ventes = [], depenses = [], remboursements = []) {
  const debut = new Date(start); const fin = new Date(end);
  const parMois = (fin - debut) / JOUR_MS > 62;
  const points = new Map();

  const curseur = parMois ? new Date(debut.getFullYear(), debut.getMonth(), 1) : debutJour(debut);
  while (curseur <= fin) {
    const cle = cleDate(curseur, parMois);
    points.set(cle, {
      cle,
      jour: parMois
        ? `${MOIS[curseur.getMonth()]} ${String(curseur.getFullYear()).slice(2)}`
        : `${String(curseur.getDate()).padStart(2, '0')}/${String(curseur.getMonth() + 1).padStart(2, '0')}`,
      ventes: 0, depenses: 0, remboursements: 0, benefice: 0,
    });
    if (parMois) curseur.setMonth(curseur.getMonth() + 1); else curseur.setDate(curseur.getDate() + 1);
  }

  const ajouter = (date, champ, montant) => {
    const point = points.get(cleDate(date, parMois));
    if (point) point[champ] += montant;
  };
  ventes.forEach((v) => {
    ajouter(v.dateAchat || v.created_at, 'ventes', toNumber(v.total_articles));
    ajouter(v.dateAchat || v.created_at, 'benefice', toNumber(v.benefice));
  });
  depenses.forEach((d) => ajouter(d.date_depense || d.created_at, 'depenses', toNumber(d.montant)));
  remboursements.forEach((r) => ajouter(r.date_remboursement || r.created_at, 'remboursements', toNumber(r.montant)));

  return { series: Array.from(points.values()), parMois };
}

/* Variation en % par rapport à la période précédente (null si pas de base) */
function variation(actuel, precedent) {
  if (!precedent) return actuel ? null : 0;
  return Math.round(((actuel - precedent) / Math.abs(precedent)) * 100);
}

export async function getRapportGlobal(period = '30days', debut = null, fin = null) {
  const profile = await getMyProfile();
  const E = profile.entreprise_id;
  const { start, end, prevStart, prevEnd } = getPeriodes(period, debut, fin);

  const [ventesRows, depenses, credits, remboursements, ventesPrecRows, depensesPrec] = await Promise.all([
    toutLire(() => supabase.from('ventes_details').select('*').eq('entreprise_id', E)
      .gte('dateAchat', start).lte('dateAchat', end).order('id', { ascending: false })),
    toutLire(() => supabase.from('depenses').select('*').eq('entreprise_id', E)
      .gte('date_depense', start).lte('date_depense', end).order('id')),
    toutLire(() => supabase.from('credits_clients').select('*').eq('entreprise_id', E)
      .gte('date_credit', start).lte('date_credit', end).order('id')),
    toutLire(() => supabase.from('remboursements_credit').select('*').eq('entreprise_id', E)
      .gte('date_remboursement', start).lte('date_remboursement', end).order('id')),
    // Période précédente : uniquement ce qu'il faut pour comparer
    toutLire(() => supabase.from('ventes_details')
      .select('*').eq('entreprise_id', E)
      .gte('dateAchat', prevStart).lte('dateAchat', prevEnd).order('id')),
    toutLire(() => supabase.from('depenses').select('id, montant').eq('entreprise_id', E)
      .gte('date_depense', prevStart).lte('date_depense', prevEnd).order('id')),
  ]);

  const ventes = groupSalesRows(ventesRows);

  // Une vente peut avoir plusieurs lignes : on ne compte chaque vente qu'une fois
  const ventesPrec = Array.from(new Map(ventesPrecRows.map((r) => [r.id, r])).values());
  const precedent = {
    chiffreAffaires: ventesPrec.reduce((s, v) => s + toNumber(v.total_articles), 0),
    beneficeNetVentes: ventesPrec.reduce((s, v) => s + toNumber(v.benefice_net ?? v.benefice), 0),
    nombreVentes: ventesPrec.length,
    totalDepenses: sumField(depensesPrec, 'montant'),
  };

  const chiffreAffaires = ventes.reduce((sum, vente) => sum + toNumber(vente.total_articles), 0);
  const totalLivraison = ventes.reduce((sum, vente) => sum + toNumber(vente.fraisLivraison), 0);
  const coutTotalVentes = ventes.reduce((sum, vente) => sum + toNumber(vente.cout_total_vente), 0);
  const ventesEncaissees = ventes
    .filter((vente) => String(vente.statut || '').toLowerCase() !== 'en_attente')
    .reduce((sum, vente) => sum + toNumber(vente.total_vente), 0);
  const beneficeNetVentes = ventes.reduce((sum, vente) => sum + toNumber(vente.benefice), 0);
  const totalDepenses = sumField(depenses, 'montant');
  const totalRemboursements = sumField(remboursements, 'montant');
  const creditsEnCours = credits
    .filter((item) => toNumber(item.reste_a_payer) > 0)
    .reduce((sum, item) => sum + toNumber(item.reste_a_payer), 0);
  const totalCredits = credits.reduce((sum, item) => sum + toNumber(item.montant_total), 0);
  const totalCreditsPayes = credits.reduce((sum, item) => sum + toNumber(item.montant_paye), 0);
  const caisseNette = beneficeNetVentes + totalRemboursements - totalDepenses;

  const topProduits = buildTopProduits(ventes);
  const { series, parMois } = buildSeries(start, end, ventes, depenses, remboursements);

  // Points clés calculés automatiquement
  const meilleurPoint = series.reduce((m, p) => (p.ventes > (m?.ventes || 0) ? p : m), null);
  const produitStar = [...topProduits].sort((a, b) => b.chiffre_affaires - a.chiffre_affaires)[0] || null;
  const pointsCles = {
    meilleurPoint, parMois,
    produitStar,
    margeMoyenne: chiffreAffaires ? Math.round((beneficeNetVentes / chiffreAffaires) * 100) : null,
    panierMoyen: ventes.length ? Math.round(chiffreAffaires / ventes.length) : 0,
  };

  return {
    period, start, end, prevStart, prevEnd,
    stats: {
      chiffreAffaires, ventesEncaissees, totalLivraison, totalDepenses, caisseNette,
      creditsEnCours, totalCredits, totalCreditsPayes, totalRemboursements,
      coutTotalVentes, beneficeNetVentes,
      nombreVentes: ventes.length, nombreDepenses: depenses.length,
      nombreCredits: credits.length, nombreRemboursements: remboursements.length,
    },
    precedent,
    variations: {
      chiffreAffaires: variation(chiffreAffaires, precedent.chiffreAffaires),
      beneficeNetVentes: variation(beneficeNetVentes, precedent.beneficeNetVentes),
      nombreVentes: variation(ventes.length, precedent.nombreVentes),
      totalDepenses: variation(totalDepenses, precedent.totalDepenses),
    },
    pointsCles,
    topProduits,
    series,
    ventes,
    depenses,
    credits,
    remboursements,
  };
}
