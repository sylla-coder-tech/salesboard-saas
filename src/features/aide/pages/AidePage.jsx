import { useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { ArrowRight, ChevronDown, Search, X } from 'lucide-react';
import { CATEGORIES, FAQ } from '../data/faq';

/* Pages accessibles par rôle (pour n'afficher que les liens utilisables) */
const PAGES_PAR_ROLE = {
  '/dashboard': ['owner', 'admin', 'vendeur', 'comptable', 'lecteur'],
  '/produits': ['owner', 'admin', 'vendeur', 'lecteur'],
  '/stock': ['owner', 'admin', 'vendeur', 'lecteur'],
  '/ventes': ['owner', 'admin', 'vendeur'],
  '/clients': ['owner', 'admin', 'vendeur', 'comptable'],
  '/credits': ['owner', 'admin', 'vendeur', 'comptable'],
  '/depenses': ['owner', 'admin', 'comptable'],
  '/factures': ['owner', 'admin', 'comptable'],
  '/rapports': ['owner', 'admin', 'comptable', 'lecteur'],
  '/equipe': ['owner', 'admin'],
  '/ma-boutique': ['owner', 'admin'],
  '/commandes': ['owner', 'admin', 'vendeur'],
};

const NOMS_PAGES = {
  '/dashboard': 'Tableau de bord', '/produits': 'Produits', '/stock': 'Stock', '/ventes': 'Ventes',
  '/clients': 'Clients', '/credits': 'Crédits', '/depenses': 'Dépenses', '/factures': 'Factures',
  '/rapports': 'Rapports', '/equipe': 'Équipe', '/ma-boutique': 'Ma boutique', '/commandes': 'Commandes',
};

/* Recherche sans tenir compte des accents ni des majuscules */
function normaliser(texte) {
  return String(texte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export default function AidePage() {
  const { profile } = useOutletContext() || {};
  const role = String(profile?.role || '').toLowerCase();
  const toutVoir = role === 'owner' || role === 'admin' || profile?.role_plateforme === 'super_admin';

  const [recherche, setRecherche] = useState('');
  const [categorie, setCategorie] = useState('');
  const [ouverte, setOuverte] = useState(null);

  /* Questions qui concernent ce rôle */
  const questionsDuRole = useMemo(
    () => FAQ.filter((q) => toutVoir || q.roles.includes(role)),
    [role, toutVoir]
  );

  const categoriesVisibles = useMemo(
    () => CATEGORIES.filter((c) => questionsDuRole.some((q) => q.categorie === c.id)),
    [questionsDuRole]
  );

  const resultats = useMemo(() => {
    const mots = normaliser(recherche).split(/\s+/).filter(Boolean);
    return questionsDuRole.filter((q) => {
      if (categorie && q.categorie !== categorie) return false;
      if (!mots.length) return true;
      const texte = normaliser(`${q.question} ${q.reponse}`);
      return mots.every((m) => texte.includes(m));
    });
  }, [questionsDuRole, recherche, categorie]);

  const peutOuvrir = (lien) => lien && (toutVoir || (PAGES_PAR_ROLE[lien] || []).includes(role) || !PAGES_PAR_ROLE[lien]);

  return (
    <section className="page-card aide-page">
      <div className="section-head">
        <div>
          <h2>Aide et questions fréquentes</h2>
          <p>Trouvez rapidement comment utiliser SalesBoard. Les réponses sont adaptées à votre rôle.</p>
        </div>
      </div>

      <div className="aide-recherche">
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          placeholder="Rechercher : promo, stock, commande, mot de passe…"
          value={recherche}
          onChange={(e) => { setRecherche(e.target.value); setOuverte(null); }}
          aria-label="Rechercher dans l'aide"
        />
        {recherche && (
          <button type="button" onClick={() => setRecherche('')} aria-label="Effacer la recherche">
            <X size={16} />
          </button>
        )}
      </div>

      <div className="aide-categories" role="tablist" aria-label="Catégories">
        {[{ id: '', label: 'Tout' }, ...categoriesVisibles].map((c) => (
          <button
            key={c.id || 'tout'}
            type="button"
            role="tab"
            aria-selected={categorie === c.id}
            className={`aide-categorie${categorie === c.id ? ' active' : ''}`}
            onClick={() => { setCategorie(c.id); setOuverte(null); }}
          >
            {c.label}
          </button>
        ))}
      </div>

      {resultats.length === 0 ? (
        <div className="aide-vide">
          <p>Aucune réponse ne correspond à « {recherche} ».</p>
          <p>Essayez un autre mot, ou demandez au propriétaire ou à un administrateur de votre entreprise.</p>
        </div>
      ) : (
        <div className="aide-liste">
          {resultats.map((q) => {
            const id = q.question;
            const estOuverte = ouverte === id || (recherche && resultats.length <= 3);
            return (
              <article key={id} className={`aide-item${estOuverte ? ' ouverte' : ''}`}>
                <button
                  type="button"
                  className="aide-question"
                  aria-expanded={estOuverte}
                  onClick={() => setOuverte(estOuverte ? null : id)}
                >
                  <span>{q.question}</span>
                  <ChevronDown size={18} className="aide-chevron" aria-hidden="true" />
                </button>
                {estOuverte && (
                  <div className="aide-reponse">
                    <p>{q.reponse}</p>
                    {peutOuvrir(q.lien) && (
                      <Link to={q.lien} className="aide-lien">
                        Aller à la page {NOMS_PAGES[q.lien] || ''} <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <p className="aide-compteur">
        {resultats.length} question{resultats.length > 1 ? 's' : ''}
        {categorie || recherche ? ` sur ${questionsDuRole.length}` : ''}
      </p>
    </section>
  );
}
