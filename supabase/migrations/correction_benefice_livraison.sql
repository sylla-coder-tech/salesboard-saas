-- =====================================================================
-- Correction du bénéfice des anciennes ventes (frais de livraison)
-- =====================================================================
-- Avant cette correction, une vente avec livraison :
--   * ajoutait les frais au total payé par le client (total_vente) ;
--   * ET les retirait aussi du bénéfice.
-- Les frais étaient donc comptés deux fois contre vous.
--
-- Désormais, quand le client paie la livraison, elle ne touche pas le bénéfice
-- (bénéfice = prix de vente − prix d'achat). Ce script remet à jour les
-- anciennes ventes concernées. Il peut être lancé plusieurs fois sans risque :
-- une vente déjà corrigée n'est plus sélectionnée.
--
-- ÉTAPE 1 : APERÇU (ne modifie rien) — ventes concernées et écart total
select count(*)                       as ventes_concernees,
       sum("fraisLivraison")          as benefice_sous_estime_gnf
from public.ventes
where coalesce("fraisLivraison", 0) > 0
  and total_articles is not null
  and total_vente = total_articles + "fraisLivraison"
  and benefice_net = total_articles - cout_total_vente - "fraisLivraison";

-- ÉTAPE 2 : CORRECTION
update public.ventes
set benefice     = total_articles - cout_total_vente,
    benefice_net = total_articles - cout_total_vente
where coalesce("fraisLivraison", 0) > 0
  and total_articles is not null
  and total_vente = total_articles + "fraisLivraison"
  and benefice_net = total_articles - cout_total_vente - "fraisLivraison";
