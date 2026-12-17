import { lazy } from 'react';
import { createBrowserRouter } from 'react-router-dom';
const LoginPage = lazy(() => import('../features/auth/pages/LoginPage'));
const ForgotPasswordPage = lazy(() => import('../features/auth/pages/ForgotPasswordPage'));
const UpdatePasswordPage = lazy(() => import('../features/auth/pages/UpdatePasswordPage'));
const AcceptInvitationPage = lazy(() => import('../features/auth/pages/AcceptInvitationPage'));
const DashboardPage = lazy(() => import('../features/dashboard/pages/DashboardPage'));
const ProduitsPage = lazy(() => import('../features/produits/pages/ProduitsPage'));
const VentesPage = lazy(() => import('../features/ventes/pages/VentesPage'));
const ClientsPage = lazy(() => import('../features/clients/pages/ClientsPage'));
const DepensesPage = lazy(() => import('../features/depenses/pages/DepensesPage'));
const CreditsPage = lazy(() => import('../features/credits/pages/CreditsPage'));
const FacturesPage = lazy(() => import('../features/factures/pages/FacturesPage'));
const RapportsPage = lazy(() => import('../features/rapports/pages/RapportsPage'));
const SettingsPage = lazy(() => import('../features/settings/pages/SettingsPage'));
const StockPage = lazy(() => import('../features/produits/pages/StockPage'));
const AdminSaasPage = lazy(() => import('../features/admin/pages/AdminSaasPage'));
const AdminInvitationsPage = lazy(() => import('../features/admin/pages/AdminInvitationsPage'));
const TeamPage = lazy(() => import('../features/team/pages/TeamPage'));
const BoutiquePage = lazy(() => import('../features/boutique/pages/BoutiquePage'));
const SuiviCommandePage = lazy(() => import('../features/boutique/pages/SuiviCommandePage'));
const CommandesPage = lazy(() => import('../features/boutique/pages/CommandesPage'));
const AidePage = lazy(() => import('../features/aide/pages/AidePage'));
const MaBoutiquePage = lazy(() => import('../features/boutique/pages/MaBoutiquePage'));
import AppShell from '../components/layout/AppShell';
import AdminSaasShell from '../components/layout/AdminSaasShell';
import {
  FeatureRoute,
  ProtectedRoute,
  PublicOnlyRoute,
  RoleRoute,
  SuperAdminRoute,
} from './guards';

export const router = createBrowserRouter([
  {
    path: '/',
    element: (
      <PublicOnlyRoute>
        <LoginPage />
      </PublicOnlyRoute>
    ),
  },
  {
    path: '/forgot-password',
    element: (
      <PublicOnlyRoute>
        <ForgotPasswordPage />
      </PublicOnlyRoute>
    ),
  },
  {
    path: '/update-password',
    element: <UpdatePasswordPage />,
  },
  {
    path: '/accept-invitation',
    element: <AcceptInvitationPage />,
  },

  // ── Routes publiques boutique (sans auth) ──────────────────────
  {
    path: '/boutique/:slug',
    element: <BoutiquePage />,
  },
  {
    path: '/suivi/:numero',
    element: <SuiviCommandePage />,
  },
  {
    path: '/suivi',
    element: <SuiviCommandePage />,
  },

  {
    path: '/',
    element: (
      <ProtectedRoute>
        <AppShell />
      </ProtectedRoute>
    ),
    children: [
      {
        path: 'dashboard',
        element: (
          <RoleRoute allowedRoles={['owner', 'admin', 'vendeur', 'comptable', 'lecteur']}>
            <DashboardPage />
          </RoleRoute>
        ),
      },
      {
        path: 'produits',
        element: (
          <RoleRoute allowedRoles={['owner', 'admin', 'vendeur', 'lecteur']}>
            <ProduitsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'stock',
        element: (
          <RoleRoute allowedRoles={['owner', 'admin', 'vendeur', 'lecteur']}>
            <StockPage />
          </RoleRoute>
        ),
      },
      {
        path: 'ventes',
        element: (
          <RoleRoute allowedRoles={['owner', 'admin', 'vendeur']}>
            <VentesPage />
          </RoleRoute>
        ),
      },
      {
        path: 'clients',
        element: (
          <RoleRoute allowedRoles={['owner', 'admin', 'vendeur', 'comptable']}>
            <ClientsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'depenses',
        element: (
          <RoleRoute allowedRoles={['owner', 'admin', 'comptable']}>
            <DepensesPage />
          </RoleRoute>
        ),
      },
      {
        path: 'credits',
        element: (
          <FeatureRoute
            check={(entreprise) => Boolean(entreprise?.credits_actifs)}
            title="Crédits indisponibles"
            message="Votre plan actuel ne permet pas d’utiliser le module crédits."
          >
            <RoleRoute allowedRoles={['owner', 'admin', 'vendeur', 'comptable']}>
              <CreditsPage />
            </RoleRoute>
          </FeatureRoute>
        ),
      },
      {
        path: 'factures',
        element: (
          <FeatureRoute
            check={(entreprise) => Boolean(entreprise?.factures_actives)}
            title="Factures indisponibles"
            message="Votre plan actuel ne permet pas d’utiliser le module factures."
          >
            <RoleRoute allowedRoles={['owner', 'admin', 'comptable']}>
              <FacturesPage />
            </RoleRoute>
          </FeatureRoute>
        ),
      },
      {
        path: 'rapports',
        element: (
          <FeatureRoute
            check={(entreprise) => Boolean(entreprise?.rapports_avances_actifs)}
            title="Rapports avancés indisponibles"
            message="Votre plan actuel ne permet pas d’accéder aux rapports avancés."
          >
            <RoleRoute allowedRoles={['owner', 'admin', 'comptable', 'lecteur']}>
              <RapportsPage />
            </RoleRoute>
          </FeatureRoute>
        ),
      },
      {
        path: 'equipe',
        element: (
          <RoleRoute allowedRoles={['owner', 'admin']}>
            <TeamPage />
          </RoleRoute>
        ),
      },
      {
        path: 'settings',
        element: (
          <RoleRoute allowedRoles={['owner', 'admin']}>
            <SettingsPage />
          </RoleRoute>
        ),
      },
      {
        path: 'ma-boutique',
        element: (
          <RoleRoute allowedRoles={['owner', 'admin']}>
            <MaBoutiquePage />
          </RoleRoute>
        ),
      },
      {
        path: 'commandes',
        element: (
          <RoleRoute allowedRoles={['owner', 'admin', 'vendeur']}>
            <CommandesPage />
          </RoleRoute>
        ),
      },
      {
        path: 'aide',
        element: (
          <RoleRoute allowedRoles={['owner', 'admin', 'vendeur', 'comptable', 'lecteur']}>
            <AidePage />
          </RoleRoute>
        ),
      },
    ],
  },

  {
    path: '/admin-saas',
    element: (
      <SuperAdminRoute>
        <AdminSaasShell />
      </SuperAdminRoute>
    ),
    children: [
      { index: true, element: <AdminSaasPage /> },
      { path: 'invitations', element: <AdminInvitationsPage /> },
    ],
  },
]);