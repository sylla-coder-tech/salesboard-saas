# SalesBoard

Application SaaS de gestion commerciale : ventes, stock, clients, crédits, dépenses,
factures, rapports, équipe et boutique en ligne avec prise de commande.

## Stack

- **Front** : React 19 + Vite, PWA (`vite-plugin-pwa`), déployé sur Vercel
- **Back** : Supabase (Postgres + RLS, Auth, Edge Functions Deno)
- **Vercel** : `api/og-boutique.js` génère les aperçus de partage (Open Graph) des boutiques

## Démarrer en local

```bash
npm install
cp .env.example .env.local   # puis remplir les valeurs
npm run dev
```

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` | Build de production dans `dist/` |
| `npm run lint` | ESLint |
| `npm run preview` | Prévisualiser le build |

## Supabase

### Edge Functions (`supabase/functions`)

| Fonction | Rôle | Authentification |
|---|---|---|
| `invite-company-user` | Invite un membre (owner/admin de l'entreprise ou super admin) | Vérifiée dans la fonction |
| `get-invitation-by-token` | Lit une invitation à partir de son token | Token d'invitation |
| `finalize-invitation-acceptance` | Rattache l'utilisateur connecté à l'entreprise | Vérifiée dans la fonction |
| `passer-commande` | Commande publique de la boutique (prix recalculés côté serveur) | Publique |
| `ai-assistant` | Assistant IA (Groq) | Session utilisateur |

Déploiement :

```bash
npx supabase login
npx supabase link --project-ref <ref-du-projet>
npx supabase functions deploy <nom-de-la-fonction>
```

Secrets nécessaires côté Supabase : `GROQ_API_KEY` (assistant IA).

### Migrations SQL (`supabase/migrations`)

Les migrations s'exécutent dans **Dashboard → SQL Editor**. Fonctions importantes :

- `decrement_stock` : déduction atomique du stock (vérifie l'entreprise et le stock disponible)
- `creer_vente` / `supprimer_vente` : création et suppression d'une vente en une seule transaction

## Rôles

- Plateforme : `super_admin` (accès à l'administration SaaS)
- Entreprise : `owner`, `admin`, `vendeur`, `comptable`, `lecteur`

Les restrictions affichées dans l'interface (`src/app/guards.jsx`) ne sont qu'un confort :
la sécurité réelle repose sur les règles RLS de Supabase et sur les contrôles des Edge Functions.
