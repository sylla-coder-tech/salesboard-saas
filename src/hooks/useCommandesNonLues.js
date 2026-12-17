import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import {
  compterCommandesNonLues,
  EVENEMENT_COMMANDES_LUES,
} from '../features/boutique/services/boutiqueService';

/** Événement envoyé quand une nouvelle commande arrive (la page Commandes se rafraîchit) */
export const EVENEMENT_COMMANDE_RECUE = 'salesboard:commande-recue';

const VERIFICATION_SECOURS = 60 * 1000; // si le temps réel est coupé
const TITRE_BASE = document.title.replace(/^\(\d+\+?\)\s*/, '');

function jouerSon() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1175].forEach((frequence, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = frequence;
      const debut = ctx.currentTime + i * 0.18;
      gain.gain.setValueAtTime(0.15, debut);
      gain.gain.exponentialRampToValueAtTime(0.001, debut + 0.35);
      osc.start(debut);
      osc.stop(debut + 0.35);
    });
  } catch {
    /* son indisponible : pas grave */
  }
}

function afficherNotificationSysteme(commande) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if (document.visibilityState === 'visible') return; // l'application est déjà à l'écran
  try {
    const total = new Intl.NumberFormat('fr-FR').format(Number(commande?.total || 0));
    const notif = new Notification('Nouvelle commande', {
      body: `${commande?.client_nom || 'Un client'} — ${total} GNF${commande?.numero_commande ? ` (${commande.numero_commande})` : ''}`,
      icon: '/pwa-192x192.png',
      tag: `commande-${commande?.id || Date.now()}`,
    });
    notif.onclick = () => {
      window.focus();
      if (window.location.pathname !== '/commandes') window.location.assign('/commandes');
      notif.close();
    };
  } catch {
    /* certains navigateurs mobiles n'autorisent les notifications que via le service worker */
  }
}

/**
 * Nombre de commandes non lues de l'entreprise, mis à jour en temps réel.
 * Met aussi à jour le titre de l'onglet « (2) … » et le badge de l'icône de
 * l'application installée, et signale chaque nouvelle commande (son,
 * notification système, message dans l'application).
 */
export function useCommandesNonLues(entrepriseId, actif) {
  const [nombre, setNombre] = useState(0);
  const [derniereCommande, setDerniereCommande] = useState(null);
  const enCours = useRef(false);

  const actualiser = useCallback(async () => {
    if (!actif || !entrepriseId || enCours.current) return;
    enCours.current = true;
    try {
      setNombre(await compterCommandesNonLues(entrepriseId));
    } catch {
      /* hors ligne : on garde la dernière valeur */
    } finally {
      enCours.current = false;
    }
  }, [actif, entrepriseId]);

  // Chargement, temps réel, et vérification de secours
  useEffect(() => {
    if (!actif || !entrepriseId) {
      setNombre(0);
      return undefined;
    }

    actualiser();

    const canal = supabase
      .channel(`commandes-${entrepriseId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'commandes', filter: `entreprise_id=eq.${entrepriseId}` },
        (changement) => {
          actualiser();
          if (changement.eventType === 'INSERT') {
            jouerSon();
            afficherNotificationSysteme(changement.new);
            setDerniereCommande(changement.new);
            window.dispatchEvent(new Event(EVENEMENT_COMMANDE_RECUE));
          }
        }
      )
      .subscribe();

    const minuterie = setInterval(actualiser, VERIFICATION_SECOURS);
    const auRetour = () => { if (document.visibilityState === 'visible') actualiser(); };
    document.addEventListener('visibilitychange', auRetour);
    window.addEventListener(EVENEMENT_COMMANDES_LUES, actualiser);

    return () => {
      supabase.removeChannel(canal);
      clearInterval(minuterie);
      document.removeEventListener('visibilitychange', auRetour);
      window.removeEventListener(EVENEMENT_COMMANDES_LUES, actualiser);
    };
  }, [actif, entrepriseId, actualiser]);

  // Titre de l'onglet et badge de l'icône de l'application
  useEffect(() => {
    document.title = nombre > 0 ? `(${nombre > 99 ? '99+' : nombre}) ${TITRE_BASE}` : TITRE_BASE;
    if ('setAppBadge' in navigator) {
      (nombre > 0 ? navigator.setAppBadge(nombre) : navigator.clearAppBadge()).catch(() => {});
    }
  }, [nombre]);

  useEffect(() => () => {
    document.title = TITRE_BASE;
    if ('clearAppBadge' in navigator) navigator.clearAppBadge().catch(() => {});
  }, []);

  return { nombre, derniereCommande, effacerDerniereCommande: () => setDerniereCommande(null) };
}
