import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { router } from '../app/router';

// Vérifie s'il existe une nouvelle version toutes les 30 minutes
const INTERVALLE_VERIFICATION = 30 * 60 * 1000;

let dejaEnregistre = false;

/**
 * Mise à jour de l'application après un déploiement.
 *
 * La PWA garde une copie du site en cache : sans ce composant, un utilisateur
 * pouvait rester sur l'ancienne version (et voir des erreurs) longtemps après
 * un déploiement. Ici :
 *  - on vérifie régulièrement s'il existe une nouvelle version ;
 *  - quand elle est prête, un bandeau propose de mettre à jour ;
 *  - sinon la mise à jour se fait d'elle-même au prochain changement de page
 *    (les formulaires protégés bloquent ce changement tant qu'ils ne sont pas
 *    enregistrés, donc aucune saisie n'est perdue).
 */
export default function PWAUpdatePrompt() {
  const [miseAJourPrete, setMiseAJourPrete] = useState(false);

  useEffect(() => {
    if (dejaEnregistre) return;
    dejaEnregistre = true;

    registerSW({
      immediate: true,
      // Nouvelle version activée : on ne recharge pas brutalement la page
      onNeedReload() {
        setMiseAJourPrete(true);
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;

        const verifier = () => {
          if (navigator.onLine) registration.update().catch(() => {});
        };

        setInterval(verifier, INTERVALLE_VERIFICATION);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') verifier();
        });
      },
    });
  }, []);

  // Mise à jour automatique au prochain changement de page
  useEffect(() => {
    if (!miseAJourPrete) return undefined;

    let cheminActuel = router.state.location.pathname;
    return router.subscribe((state) => {
      if (state.location.pathname !== cheminActuel) {
        cheminActuel = state.location.pathname;
        window.location.reload();
      }
    });
  }, [miseAJourPrete]);

  if (!miseAJourPrete) return null;

  return (
    <div
      role="status"
      style={{
        position: 'fixed',
        left: '50%',
        bottom: '20px',
        transform: 'translateX(-50%)',
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        maxWidth: 'calc(100vw - 32px)',
        padding: '12px 16px',
        borderRadius: '14px',
        background: '#0f172a',
        color: '#ffffff',
        boxShadow: '0 10px 30px rgba(15, 23, 42, 0.3)',
        fontSize: '0.95rem',
      }}
    >
      <span>Nouvelle version disponible.</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        style={{
          border: 'none',
          borderRadius: '10px',
          padding: '8px 14px',
          background: '#3b82f6',
          color: '#ffffff',
          fontWeight: 600,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        Mettre à jour
      </button>
    </div>
  );
}
