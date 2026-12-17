/** Remise en % si un prix barré (avant promo) est défini et plus élevé que le prix affiché */
export function remisePourcent(produit) {
  const barre = Number(produit?.prix_barre || 0);
  const prix = Number(produit?.prixUnitaire || 0);
  return barre > prix && prix > 0 ? Math.round((1 - prix / barre) * 100) : 0;
}
