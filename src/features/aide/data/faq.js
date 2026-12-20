/**
 * Contenu de la page Aide (FAQ).
 * roles : rôles concernés par la question ('tous' = tout le monde).
 * lien  : page de l'application liée à la réponse (facultatif).
 */
const TOUS = ['owner', 'admin', 'vendeur', 'comptable', 'lecteur'];
const GESTION = ['owner', 'admin'];
const VENTE = ['owner', 'admin', 'vendeur'];

export const CATEGORIES = [
  { id: 'demarrage', label: 'Démarrage' },
  { id: 'ventes', label: 'Ventes' },
  { id: 'stock', label: 'Stock' },
  { id: 'produits', label: 'Produits et photos' },
  { id: 'boutique', label: 'Boutique en ligne' },
  { id: 'commandes', label: 'Commandes' },
  { id: 'clients', label: 'Clients et crédits' },
  { id: 'compta', label: 'Dépenses, factures, rapports' },
  { id: 'equipe', label: 'Équipe et rôles' },
  { id: 'abonnement', label: 'Abonnement' },
  { id: 'application', label: 'Application et sécurité' },
];

export const FAQ = [
  // ── Démarrage ──
  {
    categorie: 'demarrage', roles: TOUS, lien: '/dashboard',
    question: 'Par où commencer avec SalesBoard ?',
    reponse: "1. Ajoutez vos produits (page Produits) avec leur prix et leur stock.\n2. Enregistrez vos ventes (page Ventes) : le stock baisse automatiquement.\n3. Suivez votre activité sur le Tableau de bord.\n4. Si vous vendez en ligne, créez votre boutique (page Ma boutique) et publiez vos produits.",
  },
  {
    categorie: 'demarrage', roles: TOUS,
    question: "Je ne vois pas certaines pages dans le menu. Pourquoi ?",
    reponse: "Le menu dépend de votre rôle dans l'entreprise (vendeur, comptable, lecteur…) et des options de votre abonnement (crédits, factures, rapports avancés). Demandez au propriétaire ou à un administrateur de l'entreprise si vous avez besoin d'un accès supplémentaire.",
  },
  {
    categorie: 'demarrage', roles: TOUS, lien: '/forgot-password',
    question: "J'ai oublié mon mot de passe. Que faire ?",
    reponse: "Sur la page de connexion, cliquez sur « Mot de passe oublié » et saisissez votre adresse e-mail. Vous recevrez un lien pour choisir un nouveau mot de passe.",
  },

  // ── Ventes ──
  {
    categorie: 'ventes', roles: VENTE, lien: '/ventes',
    question: 'Comment enregistrer une vente ?',
    reponse: "Page Ventes : choisissez le ou les produits, les quantités et le prix, puis renseignez le client (nom et téléphone). À l'enregistrement, la vente, ses lignes et la baisse du stock sont enregistrées en une seule opération : si un problème survient, rien n'est enregistré à moitié. Si le client n'existe pas encore, il est créé automatiquement.",
  },
  {
    categorie: 'ventes', roles: VENTE,
    question: "Pourquoi ma vente est refusée avec « Stock insuffisant » ?",
    reponse: "La quantité demandée dépasse le stock disponible du produit. SalesBoard le vérifie au moment exact de l'enregistrement : même si deux vendeurs vendent le dernier article en même temps, une seule vente passe. Ajoutez du stock (page Stock) si vous avez reçu de la marchandise.",
  },
  {
    categorie: 'ventes', roles: VENTE, lien: '/ventes',
    question: 'Comment les frais de livraison sont-ils comptés ?',
    reponse: "Choisissez « Qui paie la livraison ? » dans la vente. Si c'est le client, les frais s'ajoutent au total facturé et ne changent pas votre bénéfice (vous les reversez au livreur). Si la livraison est offerte, le client ne paie que les articles et les frais sont déduits de votre bénéfice. Bénéfice = prix de vente − prix d'achat (− livraison si offerte).",
  },
  {
    categorie: 'ventes', roles: VENTE, lien: '/ventes',
    question: 'Puis-je modifier une vente ?',
    reponse: "Oui : bouton « Modifier » dans la liste des ventes (client, statut, date, frais de livraison et qui la paie). Si vous les changez, le total et le bénéfice sont recalculés automatiquement.",
  },
  {
    categorie: 'ventes', roles: TOUS,
    question: 'Qui peut supprimer une vente ?',
    reponse: "Seuls le propriétaire et les administrateurs. Supprimer une vente remet automatiquement les quantités en stock et l'inscrit dans l'historique du stock (« Retour automatique après suppression »). Les vendeurs ne voient pas ce bouton.",
  },

  // ── Stock ──
  {
    categorie: 'stock', roles: VENTE, lien: '/stock',
    question: 'Comment ajouter du stock quand je reçois de la marchandise ?',
    reponse: "Page Stock → « Mouvement de stock » : choisissez le produit, le type « Entrée », la quantité reçue et une note (ex. « Réapprovisionnement »). Avant de valider, vous voyez le calcul (ex. 6 + 10 = 16). Le stock et l'historique sont mis à jour ensemble.",
  },
  {
    categorie: 'stock', roles: ['owner', 'admin', 'vendeur', 'lecteur'], lien: '/stock',
    question: 'Comment savoir combien il y avait après le dernier réapprovisionnement ?',
    reponse: "Page Stock → « État des stocks » : pour chaque produit, vous voyez le dernier ajout (quantité et date), le total après cet ajout, ce qui est sorti depuis et une barre du stock restant. L'historique affiche aussi « stock avant → après » pour chaque mouvement.",
  },
  {
    categorie: 'stock', roles: VENTE,
    question: 'Quelle différence entre Entrée, Sortie et Ajustement ?',
    reponse: "Entrée : vous ajoutez des articles (ex. +10).\nSortie : des articles quittent le stock hors vente (casse, cadeau…). Les ventes font leur sortie automatiquement.\nAjustement : vous fixez le stock au nombre réellement compté (inventaire), par exemple « 16 ».",
  },
  {
    categorie: 'stock', roles: GESTION,
    question: "J'ai changé le stock dans la page Produits, pourquoi ce n'est pas dans l'historique ?",
    reponse: "Modifier le stock directement dans la fiche produit ne crée pas de mouvement. Pour garder un historique complet, passez par la page Stock (Entrée, Sortie ou Ajustement).",
  },

  // ── Produits et photos ──
  {
    categorie: 'produits', roles: GESTION, lien: '/produits',
    question: 'Comment ajouter un produit ?',
    reponse: "Page Produits : référence, nom, prix unitaire, stock, et si vous le souhaitez une catégorie, une description et des photos. Le stock de départ est enregistré comme « Stock initial » dans l'historique. Vous pouvez aussi le publier directement dans votre boutique en ligne (encadré « Boutique en ligne »).",
  },
  {
    categorie: 'produits', roles: GESTION, lien: '/produits',
    question: 'Combien de photos par produit ?',
    reponse: "Jusqu'à 8 photos. Ajoutez-en plusieurs d'un coup avec « Ajouter des photos ». L'étoile choisit la photo principale (celle de la grille), les flèches changent l'ordre, la croix retire une photo. Les photos sont allégées automatiquement avant l'envoi pour que la boutique reste rapide.",
  },
  {
    categorie: 'produits', roles: GESTION,
    question: 'À quoi servent la catégorie et la description ?',
    reponse: "La catégorie (ex. « Montres homme ») crée des filtres en haut de votre boutique en ligne. La description (matière, taille, garantie…) s'affiche dans la fiche du produit et est prise en compte par la recherche.",
  },

  // ── Boutique en ligne ──
  {
    categorie: 'boutique', roles: GESTION, lien: '/ma-boutique',
    question: 'Comment créer ma boutique en ligne ?',
    reponse: "Page Ma boutique : choisissez le nom, l'adresse (lien) et la couleur, ajoutez votre logo et une bannière, puis activez la boutique. Renseignez votre numéro WhatsApp pour que les clients puissent vous envoyer leur commande.",
  },
  {
    categorie: 'boutique', roles: GESTION, lien: '/ma-boutique',
    question: 'Comment publier un produit dans la boutique ?',
    reponse: "Deux possibilités :\n• Page Produits : cochez « Afficher ce produit dans ma boutique en ligne » en créant ou modifiant le produit.\n• Page Ma boutique → onglet Produits : bouton « Publier » sur chaque produit.\nLes produits publiés portent le badge « En ligne » dans la liste des produits.",
  },
  {
    categorie: 'boutique', roles: GESTION,
    question: 'Comment mettre un produit en promotion ?',
    reponse: "Renseignez un « Prix avant promo » plus élevé que le prix affiché (page Produits ou Ma boutique). La boutique affiche alors le prix barré, un badge « −X % » et « Vous économisez … ». Videz ce champ pour arrêter la promo.",
  },
  {
    categorie: 'boutique', roles: GESTION,
    question: 'Le prix de la boutique peut-il être différent du prix en magasin ?',
    reponse: "Oui. Le « Prix public en boutique » s'applique uniquement à la boutique en ligne. Vide, c'est le prix unitaire du produit qui est affiché.",
  },
  {
    categorie: 'boutique', roles: TOUS,
    question: 'Les prix des commandes en ligne peuvent-ils être modifiés par un client ?',
    reponse: "Non. Les prix, le total et les frais de livraison sont recalculés par le serveur à partir de votre catalogue, quel que soit ce que le navigateur du client envoie.",
  },
  {
    categorie: 'boutique', roles: GESTION,
    question: 'Que voient mes clients sur la boutique ?',
    reponse: "Une grille de produits avec recherche, catégories, tri par prix et promotions ; une fiche produit avec toutes les photos (zoom, plein écran, téléchargement), la description et le stock ; un panier gardé sur leur téléphone ; et après la commande, un numéro de suivi et un bouton pour vous l'envoyer sur WhatsApp.",
  },

  // ── Commandes ──
  {
    categorie: 'commandes', roles: VENTE, lien: '/commandes',
    question: 'Comment suis-je prévenu d\u2019une nouvelle commande ?',
    reponse: "Un badge rouge avec le nombre de commandes non lues s'affiche à côté de « Commandes » dans le menu (comme les messages non lus sur WhatsApp), avec un son et un message « Nouvelle commande ». Le nombre apparaît aussi dans l'onglet du navigateur et sur l'icône de l'application installée. Activez « Activer les alertes » dans la page Commandes pour recevoir une notification quand SalesBoard est en arrière-plan.",
  },
  {
    categorie: 'commandes', roles: VENTE,
    question: 'Quand une commande est-elle considérée comme lue ?',
    reponse: "Quand vous l'ouvrez (bouton Détail) ou changez son statut (Confirmer, Livrer…). « Tout marquer comme lu » remet le compteur à zéro. L'état est partagé entre vos appareils et votre équipe.",
  },
  {
    categorie: 'commandes', roles: VENTE,
    question: 'Une commande en ligne baisse-t-elle mon stock ?',
    reponse: "Non, la boutique est indépendante : à la livraison, enregistrez la vente correspondante (page Ventes) pour que le stock et vos chiffres soient à jour.",
  },
  {
    categorie: 'commandes', roles: VENTE,
    question: 'Mon client peut-il suivre sa commande ?',
    reponse: "Oui, avec son numéro de commande (ex. CMD-2026-0012) sur la page de suivi. Pour protéger ses informations, le téléphone y est masqué et l'adresse n'est pas affichée.",
  },

  // ── Clients et crédits ──
  {
    categorie: 'clients', roles: ['owner', 'admin', 'vendeur', 'comptable'], lien: '/clients',
    question: 'Comment sont créés les clients ?',
    reponse: "Automatiquement lors d'une vente (à partir du nom et du téléphone), ou manuellement depuis la page Clients. Un client déjà connu n'est pas créé deux fois s'il a le même téléphone.",
  },
  {
    categorie: 'clients', roles: ['owner', 'admin', 'vendeur', 'comptable'], lien: '/credits',
    question: 'Comment gérer une vente à crédit ?',
    reponse: "Page Crédits (selon votre abonnement) : enregistrez le crédit du client, puis ses remboursements au fur et à mesure. Le reste à payer est calculé automatiquement.",
  },

  // ── Dépenses, factures, rapports ──
  {
    categorie: 'compta', roles: ['owner', 'admin', 'comptable'], lien: '/depenses',
    question: 'Pourquoi enregistrer mes dépenses ?',
    reponse: "Pour connaître votre vrai bénéfice : le Tableau de bord et les rapports déduisent les dépenses (loyer, transport, salaires…) de votre chiffre d'affaires.",
  },
  {
    categorie: 'compta', roles: ['owner', 'admin', 'comptable', 'lecteur'], lien: '/rapports',
    question: 'Où voir mes chiffres en détail ?',
    reponse: "Page Rapports (selon votre abonnement) : ventes, bénéfices et produits par période. Le Tableau de bord donne un résumé rapide.",
  },

  // ── Équipe et rôles ──
  {
    categorie: 'equipe', roles: GESTION, lien: '/equipe',
    question: 'Comment ajouter un membre à mon équipe ?',
    reponse: "Page Équipe : saisissez son e-mail et son rôle. Il reçoit une invitation valable 7 jours pour créer son mot de passe et rejoindre votre entreprise.",
  },
  {
    categorie: 'equipe', roles: TOUS,
    question: 'Que peut faire chaque rôle ?',
    reponse: "• Propriétaire et administrateur : tout (produits, boutique, équipe, paramètres, suppressions).\n• Vendeur : ventes, stock, clients, crédits et traitement des commandes ; il ne peut pas supprimer une vente ou une commande.\n• Comptable : clients, crédits, dépenses, factures et rapports.\n• Lecteur : consultation uniquement (tableau de bord, produits, stock, rapports).\nCes règles sont appliquées par la base de données elle-même, pas seulement par les menus.",
  },
  {
    categorie: 'equipe', roles: GESTION,
    question: "Puis-je changer le rôle du propriétaire ?",
    reponse: "Non, ni un administrateur ni le propriétaire lui-même. Personne ne peut non plus changer son propre rôle. Pour transférer l'entreprise à un autre propriétaire, contactez le support SalesBoard.",
  },

  // ── Abonnement ──
  {
    categorie: 'abonnement', roles: GESTION,
    question: "Que se passe-t-il à la fin de ma période d'essai ou de mon abonnement ?",
    reponse: "À la date d'échéance, l'accès est suspendu automatiquement (vérification toutes les heures) et un message s'affiche. Vos données sont conservées : dès que l'abonnement est renouvelé, vous retrouvez tout.",
  },
  {
    categorie: 'abonnement', roles: GESTION,
    question: 'Comment changer de plan ou activer une option (crédits, factures, rapports) ?',
    reponse: "Les plans et options sont gérés par le support SalesBoard. Contactez-le pour changer de plan ou renouveler votre abonnement.",
  },

  // ── Application et sécurité ──
  {
    categorie: 'application', roles: TOUS,
    question: 'Puis-je installer SalesBoard sur mon téléphone ?',
    reponse: "Oui. Sur Android, acceptez le message « Installer SalesBoard ». Sur iPhone, dans Safari : bouton Partager → « Sur l'écran d'accueil ». L'application s'ouvre alors comme une application normale.",
  },
  {
    categorie: 'application', roles: TOUS,
    question: '« Nouvelle version disponible » : que faire ?',
    reponse: "Cliquez sur « Mettre à jour » pour charger la dernière version. Sinon, elle se charge d'elle-même au prochain changement de page. Si un formulaire est en cours de saisie, la mise à jour attend que vous l'ayez enregistré.",
  },
  {
    categorie: 'application', roles: TOUS,
    question: 'Mes données sont-elles protégées ?',
    reponse: "Oui. Chaque entreprise ne voit que ses propres données, et chaque membre ne peut faire que ce que son rôle permet : ces règles sont vérifiées par la base de données elle-même. Les informations de vos clients ne sont jamais visibles publiquement.",
  },
];
