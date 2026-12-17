import { useEffect, useRef } from 'react';
import { MAX_PHOTOS_PRODUIT } from '../services/produitsService';

/**
 * Gestion des photos d'un produit dans le formulaire.
 * photos : liste ordonnée de { url } (déjà en ligne) ou { file, apercu } (nouvelle).
 * La première photo est la photo principale (grille de la boutique, ventes…).
 */
export default function PhotosProduit({ photos, onChange, disabled }) {
  const inputRef = useRef(null);
  const restantes = MAX_PHOTOS_PRODUIT - photos.length;

  // Libère les aperçus locaux quand ils ne servent plus
  const apercusRef = useRef([]);
  useEffect(() => {
    const actuels = photos.map((p) => p.apercu).filter(Boolean);
    apercusRef.current.filter((u) => !actuels.includes(u)).forEach((u) => URL.revokeObjectURL(u));
    apercusRef.current = actuels;
  }, [photos]);

  function ajouter(e) {
    const fichiers = [...(e.target.files || [])]
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, Math.max(restantes, 0));
    if (fichiers.length) {
      onChange([...photos, ...fichiers.map((file) => ({ file, apercu: URL.createObjectURL(file) }))]);
    }
    e.target.value = '';
  }

  function retirer(index) {
    onChange(photos.filter((_, i) => i !== index));
  }

  function deplacer(index, sens) {
    const cible = index + sens;
    if (cible < 0 || cible >= photos.length) return;
    const copie = [...photos];
    [copie[index], copie[cible]] = [copie[cible], copie[index]];
    onChange(copie);
  }

  function principale(index) {
    if (index === 0) return;
    const copie = [...photos];
    const [photo] = copie.splice(index, 1);
    onChange([photo, ...copie]);
  }

  return (
    <div className="photos-produit">
      <div className="photos-produit-grille">
        {photos.map((photo, index) => (
          <div key={photo.url || photo.apercu} className={`photos-produit-item ${index === 0 ? 'principale' : ''}`}>
            <img src={photo.url || photo.apercu} alt={`Photo ${index + 1}`} />
            {index === 0 && <span className="photos-produit-badge">Principale</span>}
            <div className="photos-produit-actions">
              <button type="button" onClick={() => deplacer(index, -1)} disabled={disabled || index === 0} title="Déplacer à gauche">‹</button>
              {index !== 0 && (
                <button type="button" onClick={() => principale(index)} disabled={disabled} title="Définir comme photo principale">★</button>
              )}
              <button type="button" onClick={() => deplacer(index, 1)} disabled={disabled || index === photos.length - 1} title="Déplacer à droite">›</button>
              <button type="button" className="retirer" onClick={() => retirer(index)} disabled={disabled} title="Retirer la photo">✕</button>
            </div>
          </div>
        ))}

        {restantes > 0 && (
          <button type="button" className="photos-produit-ajout" onClick={() => inputRef.current?.click()} disabled={disabled}>
            <span className="photos-produit-plus">+</span>
            <span>Ajouter des photos</span>
            <small>{restantes} restante{restantes > 1 ? 's' : ''}</small>
          </button>
        )}
      </div>

      <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={ajouter} />

      <p className="photos-produit-aide">
        Jusqu'à {MAX_PHOTOS_PRODUIT} photos. La première est la photo principale (★ pour en choisir une autre,
        ‹ › pour changer l'ordre). Les photos sont automatiquement allégées avant l'envoi.
      </p>
    </div>
  );
}
