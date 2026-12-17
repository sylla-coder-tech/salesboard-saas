import { useCallback, useEffect, useMemo, useState } from 'react';
import { IconBox, IconDownload, IconWhatsApp } from './BoutiqueIcons';
import { remisePourcent } from '../utils/promo';
import { Check } from 'lucide-react';

function formatGNF(value) {
  return new Intl.NumberFormat('fr-FR').format(Number(value || 0)) + ' GNF';
}

/* ── Petites icônes propres à la fiche ── */
function Svg({ children, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}
const IconAgrandir = (p) => <Svg {...p}><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></Svg>;
const IconFermer = (p) => <Svg {...p}><path d="M18 6 6 18M6 6l12 12" /></Svg>;
const IconPrecedent = (p) => <Svg {...p}><path d="m15 18-6-6 6-6" /></Svg>;
const IconSuivant = (p) => <Svg {...p}><path d="m9 18 6-6-6-6" /></Svg>;
const IconLien = (p) => <Svg {...p}><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></Svg>;
const IconCamion = (p) => <Svg {...p}><path d="M1 3h15v13H1zM16 8h4l3 3v5h-7z" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" /></Svg>;

/* Nom de fichier lisible : "montre-pour-homme-674-gd-wh-s.jpg" */
function nomFichier(produit, url, numero = 1) {
  const base = `${produit.nom || 'produit'}-${produit.reference || ''}`
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const correspondance = url.split('?')[0].match(/\.(jpe?g|png|webp|gif|avif)$/i);
  const ext = correspondance ? correspondance[1].toLowerCase() : 'jpg';
  return `${base || 'produit'}${numero > 1 ? `-${numero}` : ''}.${ext}`;
}

/**
 * Fiche produit de la boutique publique (style e-commerce) :
 * image entière avec zoom et plein écran, téléchargement de la photo,
 * navigation entre produits, achat direct, partage et suggestions.
 */
export default function FicheProduit({
  produit,
  produits,
  boutique,
  couleur,
  quantiteDansPanier,
  onFermer,
  onAjouter,
  onCommanderMaintenant,
  onChoisir,
}) {
  const [qte, setQte] = useState(quantiteDansPanier || 1);
  const [pleinEcran, setPleinEcran] = useState(false);
  const [zoom, setZoom] = useState(null);
  const [telechargement, setTelechargement] = useState(false);
  const [lienCopie, setLienCopie] = useState(false);
  const [imageChargee, setImageChargee] = useState(false);
  const [indexPhoto, setIndexPhoto] = useState(0);
  const [debutToucher, setDebutToucher] = useState(null);

  /* Photos : principale puis supplémentaires */
  const photos = useMemo(
    () => [produit.image_url, ...(produit.images || [])].filter(Boolean),
    [produit.image_url, produit.images]
  );
  const plusieursPhotos = photos.length > 1;
  const photoActuelle = photos[indexPhoto] || photos[0] || null;

  const stock = Number(produit.stock || 0);
  const enStock = stock > 0;
  const fraisLivraison = Number(boutique?.frais_livraison_defaut || 0);
  const livraisonIncluse = Boolean(boutique?.livraison_incluse_defaut);

  /* Produit précédent / suivant dans la liste affichée */
  const index = produits.findIndex((p) => p.id === produit.id);
  const precedent = index > 0 ? produits[index - 1] : null;
  const suivant = index >= 0 && index < produits.length - 1 ? produits[index + 1] : null;

  /* Suggestions : les produits suivants, en boucle */
  const suggestions = useMemo(() => {
    if (produits.length <= 1) return [];
    const autres = [...produits.slice(index + 1), ...produits.slice(0, Math.max(index, 0))];
    return autres.filter((p) => p.id !== produit.id).slice(0, 4);
  }, [produits, produit.id, index]);

  const lienProduit = `${window.location.origin}/boutique/${boutique?.slug}?produit=${encodeURIComponent(produit.reference || '')}`;

  /* Changement de produit : on repart d'un état propre */
  const [produitAffiche, setProduitAffiche] = useState(produit.id);
  if (produitAffiche !== produit.id) {
    setProduitAffiche(produit.id);
    setQte(quantiteDansPanier || 1);
    setZoom(null);
    setImageChargee(false);
    setLienCopie(false);
    setIndexPhoto(0);
  }

  function changerPhoto(sens) {
    if (!plusieursPhotos) return;
    setIndexPhoto((i) => (i + sens + photos.length) % photos.length);
    setImageChargee(false);
    setZoom(null);
  }

  function choisirPhoto(i) {
    if (i === indexPhoto) return;
    setIndexPhoto(i);
    setImageChargee(false);
    setZoom(null);
  }

  /* Glisser le doigt sur la photo (mobile) */
  function finToucher(e) {
    if (debutToucher === null) return;
    const dx = e.changedTouches[0].clientX - debutToucher;
    setDebutToucher(null);
    if (Math.abs(dx) < 40) return;
    if (plusieursPhotos) changerPhoto(dx < 0 ? 1 : -1);
    else if (dx < 0 && suivant) onChoisir(suivant);
    else if (dx > 0 && precedent) onChoisir(precedent);
  }

  /* Clavier : Échap ferme, ← → changent de produit */
  const gererClavier = useCallback((e) => {
    if (e.key === 'Escape') {
      if (pleinEcran) setPleinEcran(false);
      else onFermer();
    } else if (e.key === 'ArrowLeft') {
      if (plusieursPhotos) changerPhoto(-1);
      else if (precedent && !pleinEcran) onChoisir(precedent);
    } else if (e.key === 'ArrowRight') {
      if (plusieursPhotos) changerPhoto(1);
      else if (suivant && !pleinEcran) onChoisir(suivant);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pleinEcran, precedent, suivant, onFermer, onChoisir, plusieursPhotos, photos.length]);

  useEffect(() => {
    document.addEventListener('keydown', gererClavier);
    return () => document.removeEventListener('keydown', gererClavier);
  }, [gererClavier]);

  /* Empêche la page derrière de défiler */
  useEffect(() => {
    const avant = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = avant; };
  }, []);

  /* Zoom qui suit la souris (ordinateur) */
  function suivreSouris(e) {
    const r = e.currentTarget.getBoundingClientRect();
    setZoom({
      x: ((e.clientX - r.left) / r.width) * 100,
      y: ((e.clientY - r.top) / r.height) * 100,
    });
  }

  async function telechargerImage() {
    if (!photoActuelle || telechargement) return;
    setTelechargement(true);
    try {
      const reponse = await fetch(photoActuelle, { mode: 'cors' });
      if (!reponse.ok) throw new Error('téléchargement impossible');
      const blob = await reponse.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = nomFichier(produit, photoActuelle, indexPhoto + 1);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // Repli : ouvre l'image dans un nouvel onglet (appui long → enregistrer)
      window.open(photoActuelle, '_blank', 'noopener');
    } finally {
      setTelechargement(false);
    }
  }

  function partagerWhatsApp() {
    const msg = `${produit.nom} — ${formatGNF(produit.prixUnitaire)}\nDisponible sur ${boutique?.nom_boutique} :\n${lienProduit}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  }

  async function copierLien() {
    try {
      await navigator.clipboard.writeText(lienProduit);
    } catch {
      window.prompt('Copiez le lien du produit :', lienProduit);
    }
    setLienCopie(true);
    setTimeout(() => setLienCopie(false), 2000);
  }

  return (
    <div className="fiche-overlay" onClick={onFermer}>
      <div
        className="fiche-modal"
        role="dialog"
        aria-modal="true"
        aria-label={produit.nom}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="fiche-fermer" onClick={onFermer} type="button" aria-label="Fermer">
          <IconFermer />
        </button>

        <div className="fiche-grille">
          {/* ════ Galerie ════ */}
          <div className="fiche-galerie">
            <div
              className={`fiche-image-cadre ${zoom ? 'zoom' : ''}`}
              onMouseMove={photoActuelle ? suivreSouris : undefined}
              onMouseLeave={() => setZoom(null)}
              onClick={() => photoActuelle && setPleinEcran(true)}
              onTouchStart={(e) => setDebutToucher(e.touches[0].clientX)}
              onTouchEnd={finToucher}
            >
              {photoActuelle ? (
                <>
                  {!imageChargee && <div className="fiche-image-squelette" />}
                  <img
                    key={photoActuelle}
                    src={photoActuelle}
                    alt={produit.nom}
                    className="fiche-image"
                    onLoad={() => setImageChargee(true)}
                    style={zoom ? { transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
                  />
                </>
              ) : (
                <div className="fiche-image-vide" style={{ background: `${couleur}14` }}>
                  <IconBox size={64} />
                </div>
              )}

              {plusieursPhotos ? (
                <>
                  <button type="button" className="fiche-nav gauche" aria-label="Photo précédente"
                    onClick={(e) => { e.stopPropagation(); changerPhoto(-1); }}>
                    <IconPrecedent />
                  </button>
                  <button type="button" className="fiche-nav droite" aria-label="Photo suivante"
                    onClick={(e) => { e.stopPropagation(); changerPhoto(1); }}>
                    <IconSuivant />
                  </button>
                  <span className="fiche-compteur">{indexPhoto + 1} / {photos.length}</span>
                </>
              ) : (
                <>
                  {precedent && (
                    <button type="button" className="fiche-nav gauche" aria-label="Produit précédent"
                      onClick={(e) => { e.stopPropagation(); onChoisir(precedent); }}>
                      <IconPrecedent />
                    </button>
                  )}
                  {suivant && (
                    <button type="button" className="fiche-nav droite" aria-label="Produit suivant"
                      onClick={(e) => { e.stopPropagation(); onChoisir(suivant); }}>
                      <IconSuivant />
                    </button>
                  )}
                </>
              )}
            </div>

            {plusieursPhotos && (
              <div className="fiche-miniatures">
                {photos.map((url, i) => (
                  <button key={url} type="button" aria-label={`Photo ${i + 1}`}
                    className={`fiche-miniature ${i === indexPhoto ? 'active' : ''}`}
                    style={i === indexPhoto ? { borderColor: couleur } : undefined}
                    onClick={() => choisirPhoto(i)}>
                    <img src={url} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            )}

            {photoActuelle && (
              <div className="fiche-image-actions">
                <button type="button" className="fiche-btn-secondaire" onClick={() => setPleinEcran(true)}>
                  <IconAgrandir size={16} /> Agrandir
                </button>
                <button type="button" className="fiche-btn-secondaire" onClick={telechargerImage} disabled={telechargement}>
                  <IconDownload size={16} /> {telechargement ? 'Téléchargement…' : <span>Télécharger<span className="fiche-masque-mobile"> la photo</span></span>}
                </button>
              </div>
            )}
          </div>

          {/* ════ Informations ════ */}
          <div className="fiche-infos">
            {(precedent || suivant) && (
              <div className="fiche-produits-nav">
                <button type="button" onClick={() => precedent && onChoisir(precedent)} disabled={!precedent}>
                  <IconPrecedent size={14} /> Produit précédent
                </button>
                <button type="button" onClick={() => suivant && onChoisir(suivant)} disabled={!suivant}>
                  Produit suivant <IconSuivant size={14} />
                </button>
              </div>
            )}
            <p className="fiche-boutique">{boutique?.nom_boutique}</p>
            <h2 className="fiche-nom">{produit.nom}</h2>
            {produit.reference && <p className="fiche-ref">Réf : {produit.reference}</p>}

            <div className="fiche-prix-ligne">
              <p className="fiche-prix" style={{ color: couleur }}>{formatGNF(produit.prixUnitaire)}</p>
              {remisePourcent(produit) > 0 && (
                <>
                  <s className="fiche-prix-barre">{formatGNF(produit.prix_barre)}</s>
                  <span className="fiche-remise">−{remisePourcent(produit)} %</span>
                </>
              )}
            </div>
            {remisePourcent(produit) > 0 && (
              <p className="fiche-economie">Vous économisez {formatGNF(produit.prix_barre - produit.prixUnitaire)}</p>
            )}
            {produit.categorie && <p className="fiche-categorie">{produit.categorie}</p>}

            {produit.description && (
              <div className="fiche-description">{produit.description}</div>
            )}

            <div className="fiche-stock">
              {enStock ? (
                stock <= 5 ? (
                  <span className="fiche-pastille faible">Plus que {stock} en stock — commandez vite</span>
                ) : (
                  <span className="fiche-pastille ok">En stock — {stock} disponibles</span>
                )
              ) : (
                <span className="fiche-pastille rupture">Rupture de stock</span>
              )}
            </div>

            {enStock && (
              <>
                <div className="fiche-quantite-ligne">
                  <span className="fiche-label">Quantité</span>
                  <div className="fiche-quantite">
                    <button type="button" onClick={() => setQte((q) => Math.max(1, q - 1))} disabled={qte <= 1} aria-label="Diminuer">−</button>
                    <span>{qte}</span>
                    <button type="button" onClick={() => setQte((q) => Math.min(stock, q + 1))} disabled={qte >= stock} aria-label="Augmenter">+</button>
                  </div>
                </div>

                <div className="fiche-boutons">
                  <button type="button" className="fiche-btn-panier" style={{ color: couleur, borderColor: couleur }}
                    onClick={() => onAjouter(qte)}>
                    Ajouter au panier
                  </button>
                  <button type="button" className="fiche-btn-acheter" style={{ background: couleur }}
                    onClick={() => onCommanderMaintenant(qte)}>
                    Commander maintenant — {formatGNF(qte * produit.prixUnitaire)}
                  </button>
                </div>
              </>
            )}

            <div className="fiche-livraison">
              <IconCamion size={18} />
              <span>
                {livraisonIncluse
                  ? 'Livraison incluse dans le prix'
                  : fraisLivraison > 0
                  ? `Livraison : ${formatGNF(fraisLivraison)}`
                  : 'Livraison à convenir avec la boutique'}
              </span>
            </div>

            <div className="fiche-partage">
              <span className="fiche-label">Partager</span>
              <button type="button" className="fiche-btn-partage whatsapp" onClick={partagerWhatsApp}>
                <IconWhatsApp size={16} /> WhatsApp
              </button>
              <button type="button" className="fiche-btn-partage" onClick={copierLien}>
                <IconLien size={16} /> {lienCopie ? <>Lien copié <Check size={14} /></> : 'Copier le lien'}
              </button>
            </div>
          </div>
        </div>

        {/* ════ Suggestions ════ */}
        {suggestions.length > 0 && (
          <div className="fiche-suggestions">
            <h3>Vous aimerez aussi</h3>
            <div className="fiche-suggestions-grille">
              {suggestions.map((p) => (
                <button key={p.id} type="button" className="fiche-suggestion" onClick={() => onChoisir(p)}>
                  <div className="fiche-suggestion-img">
                    {p.image_url
                      ? <img src={p.image_url} alt={p.nom} loading="lazy" />
                      : <IconBox size={28} />}
                  </div>
                  <span className="fiche-suggestion-nom">{p.nom}</span>
                  <span className="fiche-suggestion-prix" style={{ color: couleur }}>
                    {formatGNF(p.prixUnitaire)}
                    {remisePourcent(p) > 0 && <s className="fiche-suggestion-barre">{formatGNF(p.prix_barre)}</s>}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ════ Plein écran ════ */}
      {pleinEcran && (
        <div className="fiche-plein-ecran" onClick={(e) => { e.stopPropagation(); setPleinEcran(false); }}>
          <img src={photoActuelle} alt={produit.nom} onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => setDebutToucher(e.touches[0].clientX)} onTouchEnd={finToucher} />
          {plusieursPhotos && (
            <>
              <span className="fiche-plein-ecran-compteur">{indexPhoto + 1} / {photos.length}</span>
              <button type="button" className="fiche-plein-ecran-nav gauche" aria-label="Photo précédente"
                onClick={(e) => { e.stopPropagation(); changerPhoto(-1); }}>
                <IconPrecedent />
              </button>
              <button type="button" className="fiche-plein-ecran-nav droite" aria-label="Photo suivante"
                onClick={(e) => { e.stopPropagation(); changerPhoto(1); }}>
                <IconSuivant />
              </button>
            </>
          )}
          <div className="fiche-plein-ecran-actions" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={telechargerImage} disabled={telechargement}>
              <IconDownload size={16} /> {telechargement ? 'Téléchargement…' : 'Télécharger'}
            </button>
            <button type="button" onClick={() => setPleinEcran(false)} aria-label="Fermer le plein écran">
              <IconFermer size={16} /> Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
