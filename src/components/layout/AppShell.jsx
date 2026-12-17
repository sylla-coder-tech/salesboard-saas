import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { PageLoader } from '../PageLoader';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { signOutUser } from '../../features/auth/services/authService';
import { useAuthContextData } from '../../features/auth/services/useAuthContext';
import PWAInstallPrompt from '../PWAInstallPrompt';
import { useCommandesNonLues } from '../../hooks/useCommandesNonLues';

const menuItems = [
  {
    label: 'Tableau de bord',
    path: '/dashboard',
    roles: ['owner', 'admin', 'vendeur', 'comptable', 'lecteur'],
    isEnabled: () => true,
  },
  {
    label: 'Produits',
    path: '/produits',
    roles: ['owner', 'admin', 'vendeur', 'lecteur'],
    isEnabled: () => true,
  },
  {
    label: 'Stock',
    path: '/stock',
    roles: ['owner', 'admin', 'vendeur', 'lecteur'],
    isEnabled: () => true,
  },
  {
    label: 'Ventes',
    path: '/ventes',
    roles: ['owner', 'admin', 'vendeur'],
    isEnabled: () => true,
  },
  {
    label: 'Clients',
    path: '/clients',
    roles: ['owner', 'admin', 'vendeur', 'comptable'],
    isEnabled: () => true,
  },
  {
    label: 'Dépenses',
    path: '/depenses',
    roles: ['owner', 'admin', 'comptable'],
    isEnabled: () => true,
  },
  {
    label: 'Crédits',
    path: '/credits',
    roles: ['owner', 'admin', 'vendeur', 'comptable'],
    isEnabled: (entreprise) => Boolean(entreprise?.credits_actifs),
  },
  {
    label: 'Factures',
    path: '/factures',
    roles: ['owner', 'admin', 'comptable'],
    isEnabled: (entreprise) => Boolean(entreprise?.factures_actives),
  },
  {
    label: 'Rapports',
    path: '/rapports',
    roles: ['owner', 'admin', 'comptable', 'lecteur'],
    isEnabled: (entreprise) => Boolean(entreprise?.rapports_avances_actifs),
  },
  {
    label: 'Équipe',
    path: '/equipe',
    roles: ['owner', 'admin'],
    isEnabled: () => true,
  },
  {
    label: 'Paramètres',
    path: '/settings',
    roles: ['owner', 'admin'],
    isEnabled: () => true,
  },
  {
    label: 'Ma Boutique',
    path: '/ma-boutique',
    roles: ['owner', 'admin'],
    isEnabled: () => true,
  },
  {
    label: 'Commandes',
    path: '/commandes',
    roles: ['owner', 'admin', 'vendeur'],
    isEnabled: () => true,
  },
  {
    label: 'Aide',
    path: '/aide',
    roles: ['owner', 'admin', 'vendeur', 'comptable', 'lecteur'],
    isEnabled: () => true,
  },
];

function hasRole(userRole, allowedRoles = []) {
  return allowedRoles.includes(String(userRole || '').toLowerCase());
}

export default function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { loading, profile, entreprise } = useAuthContextData();

  // Barre du haut fixe : elle devient compacte dès qu'on fait défiler la page
  const [pageDefilee, setPageDefilee] = useState(false);
  useEffect(() => {
    const auDefilement = () => setPageDefilee(window.scrollY > 24);
    auDefilement();
    window.addEventListener('scroll', auDefilement, { passive: true });
    return () => window.removeEventListener('scroll', auDefilement);
  }, []);

  const visibleMenuItems = useMemo(() => {
    const role = String(profile?.role || '').toLowerCase();

    return menuItems.filter((item) => {
      const roleAllowed = hasRole(role, item.roles);
      const featureEnabled = item.isEnabled(entreprise);
      return roleAllowed && featureEnabled;
    });
  }, [profile?.role, entreprise]);

  // Commandes non lues (badge comme les messages non lus sur WhatsApp)
  const voitCommandes = visibleMenuItems.some((item) => item.path === '/commandes');
  const { nombre: commandesNonLues, derniereCommande, effacerDerniereCommande } =
    useCommandesNonLues(entreprise?.id, voitCommandes);
  const badgeCommandes = commandesNonLues > 99 ? '99+' : String(commandesNonLues);

  useEffect(() => {
    if (!derniereCommande) return undefined;
    const minuterie = setTimeout(effacerDerniereCommande, 8000);
    return () => clearTimeout(minuterie);
  }, [derniereCommande]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleLogout() {
    try {
      await signOutUser();
      setMobileMenuOpen(false);
      navigate('/');
    } catch (error) {
      console.error('Erreur de déconnexion :', error.message);
    }
  }

  function closeMobileMenu() {
    setMobileMenuOpen(false);
  }

  function toggleMobileMenu() {
    setMobileMenuOpen((prev) => !prev);
  }

  // Ferme le menu mobile quand la page change (ajustement pendant le rendu,
  // plutôt qu'un setState dans un useEffect qui provoque un rendu en cascade).
  const [lastPathname, setLastPathname] = useState(location.pathname);
  if (lastPathname !== location.pathname) {
    setLastPathname(location.pathname);
    setMobileMenuOpen(false);
  }

  useEffect(() => {
    function handleResize() {
      if (window.innerWidth > 768) {
        setMobileMenuOpen(false);
      }
    }

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div className="app-shell">
      {mobileMenuOpen ? (
        <div className="mobile-overlay" onClick={closeMobileMenu} />
      ) : null}

      <aside className={`sidebar ${mobileMenuOpen ? 'sidebar-mobile-open' : ''}`}>
        <div className="brand-box">
          <div className="sidebar-brand-logo">
            {entreprise?.logo_url ? (
              <img src={entreprise.logo_url} alt={entreprise.nom || 'Entreprise'} />
            ) : (
              <span>{(entreprise?.nom || 'E')[0].toUpperCase()}</span>
            )}
          </div>

          <h2 className="notranslate" translate="no">{loading ? 'Chargement...' : entreprise?.nom || 'SalesBoard'}</h2>
          <p>
            {loading
              ? 'Chargement du compte...'
              : profile?.role
              ? `Espace ${profile.role}`
              : 'Gestion commerciale premium pour entreprises'}
          </p>
        </div>

        <nav className="sidebar-nav">
          {visibleMenuItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              onClick={closeMobileMenu}
              className={location.pathname === item.path ? 'nav-link active notranslate' : 'nav-link notranslate '}
            >
              {item.label}
              {item.path === '/commandes' && commandesNonLues > 0 && (
                <span className="nav-badge" aria-label={`${commandesNonLues} commande(s) non lue(s)`}>
                  {badgeCommandes}
                </span>
              )}
            </Link>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button className="sidebar-logout-btn" onClick={handleLogout}>
            Déconnexion
          </button>
        </div>
      </aside>

      <div className="main-layout">
        <div className="mobile-topbar">
          <button
            className="menu-toggle-btn"
            onClick={toggleMobileMenu}
            aria-label="Ouvrir le menu"
            type="button"
          >
            <Menu size={20} />
            {commandesNonLues > 0 && <span className="menu-toggle-badge">{badgeCommandes}</span>}
          </button>

          <div className="mobile-brand mobile-brand-with-logo">
            <div className="mobile-brand-logo">
              {entreprise?.logo_url ? (
                <img src={entreprise.logo_url} alt={entreprise.nom || 'Entreprise'} />
              ) : (
                <span>{(entreprise?.nom || 'E')[0].toUpperCase()}</span>
              )}
            </div>

            <span className="notranslate" translate="no">{loading ? '...' : entreprise?.nom || 'SalesBoard'}</span>
          </div>

          <button className="ghost-topbar-btn" onClick={handleLogout} type="button">
            Sortir
          </button>
        </div>

        <header className={`topbar${pageDefilee ? ' topbar-compacte' : ''}`}>
          <div className="topbar-brand-wrap">
            <div className="topbar-brand-logo">
              {entreprise?.logo_url ? (
                <img src={entreprise.logo_url} alt={entreprise.nom || 'Entreprise'} />
              ) : (
                <span>{(entreprise?.nom || 'E')[0].toUpperCase()}</span>
              )}
            </div>

            <div>
              <h1>{loading ? 'Chargement...' : entreprise?.nom || 'Espace de gestion'}</h1>
              <p>
                {loading
                  ? 'Chargement des informations de votre entreprise...'
                  : `Bienvenue${profile?.nom_complet ? `, ${profile.nom_complet}` : ''}. Gérez vos ventes, crédits, dépenses et performances en temps réel.`}
              </p>
            </div>
          </div>

          <button className="ghost-topbar-btn desktop-only" onClick={handleLogout} type="button">
            Déconnexion
          </button>
        </header>

        <main className="page-content">
          <div className="page-section">
            <Suspense fallback={<PageLoader />}>
              <Outlet context={{ profile, entreprise }} />
            </Suspense>
          </div>
        </main>
      </div>

      {/* Bannière d'installation PWA (Android + iOS) */}
      <PWAInstallPrompt />

      {derniereCommande && (
        <div className="toast-commande" role="status">
          <div>
            <strong>Nouvelle commande</strong>
            <span>
              {derniereCommande.client_nom || 'Un client'} —{' '}
              {new Intl.NumberFormat('fr-FR').format(Number(derniereCommande.total || 0))} GNF
            </span>
          </div>
          {location.pathname !== '/commandes' && (
            <Link to="/commandes" onClick={effacerDerniereCommande} className="toast-commande-voir">
              Voir
            </Link>
          )}
          <button type="button" onClick={effacerDerniereCommande} aria-label="Fermer"><X size={16} /></button>
        </div>
      )}
    </div>
  );
}