import { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { getProduits } from '../services/produitsService';
import { addMouvementStock, getMouvementsStock } from '../services/stockService';

const initialForm = {
  produit_id: '',
  type_mouvement: 'entree',
  quantite: '',
  note: '',
};

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleDateString('fr-FR');
}

const nombre = (v) => new Intl.NumberFormat('fr-FR').format(Number(v || 0));

function formatStockAvantApres(mouvement) {
  if (mouvement.stock_apres === null || mouvement.stock_apres === undefined) return '—';
  if (mouvement.stock_avant === null || mouvement.stock_avant === undefined) return `→ ${nombre(mouvement.stock_apres)}`;
  return `${nombre(mouvement.stock_avant)} → ${nombre(mouvement.stock_apres)}`;
}

/* Un réapprovisionnement = une entrée saisie (ou le stock initial),
   pas un retour automatique après suppression d'une vente */
function estReapprovisionnement(mouvement) {
  return mouvement.type_mouvement === 'entree' && !String(mouvement.note || '').startsWith('Retour automatique');
}

function formatTypeMouvement(type) {
  if (type === 'entree') return 'Entrée';
  if (type === 'sortie') return 'Sortie';
  if (type === 'ajustement') return 'Ajustement';
  return type || '-';
}

export default function StockPage() {
  // Le lecteur consulte le stock sans pouvoir le modifier
  const { profile } = useOutletContext() || {};
  const lectureSeule = String(profile?.role || '').toLowerCase() === 'lecteur';
  const [produits, setProduits] = useState([]);
  const [mouvements, setMouvements] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  async function loadData() {
    try {
      setLoading(true);
      setError('');

      const [produitsData, mouvementsData] = await Promise.all([
        getProduits(),
        getMouvementsStock(),
      ]);

      setProduits(produitsData || []);
      setMouvements(mouvementsData || []);
    } catch (err) {
      setError(err.message || 'Erreur lors du chargement du stock');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  const selectedProduit = useMemo(() => {
    return produits.find((produit) => String(produit.id) === String(form.produit_id)) || null;
  }, [produits, form.produit_id]);

  /* Dernier réapprovisionnement de chaque produit (les mouvements arrivent du plus récent au plus ancien) */
  const dernierAjoutParProduit = useMemo(() => {
    const map = {};
    mouvements.forEach((m) => {
      if (!map[m.produit_id] && estReapprovisionnement(m)) map[m.produit_id] = m;
    });
    return map;
  }, [mouvements]);

  /* État des stocks : stock actuel comparé au total après le dernier ajout */
  const [recherche, setRecherche] = useState('');
  const etatStocks = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return produits
      .filter((p) => !q || (p.nom || '').toLowerCase().includes(q) || (p.reference || '').toLowerCase().includes(q))
      .map((p) => {
        const ajout = dernierAjoutParProduit[p.id] || null;
        const stock = Number(p.stock || 0);
        const total = ajout?.stock_apres !== null && ajout?.stock_apres !== undefined ? Number(ajout.stock_apres) : null;
        const sortiDepuis = total !== null ? Math.max(total - stock, 0) : null;
        const pourcentage = total ? Math.max(0, Math.min(100, Math.round((stock / total) * 100))) : null;
        return { produit: p, ajout, stock, total, sortiDepuis, pourcentage };
      })
      .sort((a, b) => (a.pourcentage ?? 101) - (b.pourcentage ?? 101));
  }, [produits, dernierAjoutParProduit, recherche]);

  /* Aperçu du résultat dans le formulaire */
  const apercu = useMemo(() => {
    if (!selectedProduit || form.quantite === '') return null;
    const avant = Number(selectedProduit.stock || 0);
    const q = Number(form.quantite || 0);
    if (form.type_mouvement === 'entree') return { texte: `${nombre(avant)} + ${nombre(q)} = ${nombre(avant + q)}`, apres: avant + q };
    if (form.type_mouvement === 'sortie') return { texte: `${nombre(avant)} − ${nombre(q)} = ${nombre(avant - q)}`, apres: avant - q };
    return { texte: `${nombre(avant)} → ${nombre(q)}`, apres: q };
  }, [selectedProduit, form.quantite, form.type_mouvement]);
  const ajoutSelectionne = selectedProduit ? dernierAjoutParProduit[selectedProduit.id] : null;

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccessMsg('');

    try {
      const mouvement = await addMouvementStock(form);
      setForm(initialForm);
      setSuccessMsg(
        mouvement?.stock_apres !== undefined
          ? `Mouvement enregistré : stock passé de ${nombre(mouvement.stock_avant)} à ${nombre(mouvement.stock_apres)}.`
          : 'Mouvement de stock enregistré avec succès.'
      );
      await loadData();
    } catch (err) {
      setError(err.message || 'Erreur lors de l’enregistrement du mouvement');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {!lectureSeule && (
      <section className="page-card">
        <div className="section-head">
          <div>
            <h2>Mouvement de stock</h2>
            <p>Ajoutez une entrée, une sortie ou un ajustement de stock.</p>
          </div>
        </div>

        <form className="product-form-grid stock-form-grid" onSubmit={handleSubmit}>
          <div className="stock-form-block stock-form-block-full">
            <div className="stock-block-title">Saisie du mouvement</div>

            <div className="stock-form-inner-grid">
              <div className="form-group">
                <label>Produit</label>
                <select
                  name="produit_id"
                  value={form.produit_id}
                  onChange={handleChange}
                  required
                >
                  <option value="">Sélectionner un produit</option>
                  {produits.map((produit) => (
                    <option key={produit.id} value={produit.id}>
                      {produit.nom} ({produit.reference})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Type de mouvement</label>
                <select
                  name="type_mouvement"
                  value={form.type_mouvement}
                  onChange={handleChange}
                  required
                >
                  <option value="entree">Entrée</option>
                  <option value="sortie">Sortie</option>
                  <option value="ajustement">Ajustement</option>
                </select>
              </div>

              <div className="form-group">
                <label>Quantité</label>
                <input
                  type="number"
                  name="quantite"
                  placeholder="Ex: 5"
                  min="0"
                  value={form.quantite}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-group">
                <label>Note</label>
                <input
                  type="text"
                  name="note"
                  placeholder="Ex: Réapprovisionnement"
                  value={form.note}
                  onChange={handleChange}
                />
              </div>
            </div>

            <div className="stock-live-summary">
              <div className="stock-live-item">
                <span>Produit sélectionné</span>
                <strong>{selectedProduit?.nom || 'Aucun produit'}</strong>
              </div>

              <div className="stock-live-item">
                <span>Référence</span>
                <strong>{selectedProduit?.reference || '-'}</strong>
              </div>

              <div className="stock-live-item">
                <span>Stock actuel</span>
                <strong>{selectedProduit?.stock ?? '-'}</strong>
              </div>

              <div className="stock-live-item">
                <span>Dernier ajout</span>
                <strong>
                  {!selectedProduit
                    ? '-'
                    : ajoutSelectionne
                    ? `+${nombre(ajoutSelectionne.quantite)} le ${formatDate(ajoutSelectionne.created_at)}`
                    : 'Aucun'}
                </strong>
              </div>

              <div className="stock-live-item">
                <span>Total après ce dernier ajout</span>
                <strong>
                  {ajoutSelectionne?.stock_apres !== null && ajoutSelectionne?.stock_apres !== undefined
                    ? nombre(ajoutSelectionne.stock_apres)
                    : '-'}
                </strong>
              </div>

              <div className={`stock-live-item${apercu && apercu.apres < 0 ? ' stock-live-erreur' : ''}`}>
                <span>Après ce mouvement</span>
                <strong>{apercu ? apercu.texte : '-'}</strong>
              </div>
            </div>
          </div>

          {error ? <p className="error-text">{error}</p> : null}
          {successMsg ? <p className="success-text">{successMsg}</p> : null}

          <div className="form-actions">
            <button className="primary-btn" type="submit" disabled={submitting}>
              {submitting ? 'Enregistrement...' : 'Enregistrer le mouvement'}
            </button>
          </div>
        </form>
      </section>
      )}

      <section className="page-card">
        <div className="section-head">
          <div>
            <h2>État des stocks</h2>
            <p>Pour chaque produit : le total après le dernier réapprovisionnement et ce qui en est sorti depuis.</p>
          </div>
          <input
            type="search"
            className="stock-recherche"
            placeholder="Rechercher un produit…"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
          />
        </div>

        {loading ? (
          <p>Chargement…</p>
        ) : etatStocks.length === 0 ? (
          <p>Aucun produit.</p>
        ) : (
          <div className="stock-etat-liste">
            {etatStocks.map(({ produit, ajout, stock, total, sortiDepuis, pourcentage }) => (
              <article key={produit.id} className="stock-etat-carte">
                <div className="stock-etat-tete">
                  <div>
                    <h3>{produit.nom}</h3>
                    <p>Réf : {produit.reference || '-'}</p>
                  </div>
                  <div className="stock-etat-actuel">
                    <span>Stock actuel</span>
                    <strong className={stock === 0 ? 'rupture' : stock <= 5 ? 'faible' : ''}>{nombre(stock)}</strong>
                  </div>
                </div>

                {ajout ? (
                  <>
                    <div className="stock-etat-details">
                      <div><span>Dernier ajout</span><strong>+{nombre(ajout.quantite)}</strong><small>{formatDate(ajout.created_at)}</small></div>
                      <div><span>Total après l'ajout</span><strong>{total !== null ? nombre(total) : '—'}</strong>{ajout.stock_avant !== null && ajout.stock_avant !== undefined && <small>(il en restait {nombre(ajout.stock_avant)})</small>}</div>
                      <div><span>Sorti depuis</span><strong>{sortiDepuis !== null ? nombre(sortiDepuis) : '—'}</strong></div>
                    </div>
                    {pourcentage !== null ? (
                      <div className="stock-etat-barre" title={`${pourcentage} % du stock restant`}>
                        <div
                          className={`stock-etat-remplissage${pourcentage <= 20 ? ' bas' : pourcentage <= 50 ? ' moyen' : ''}`}
                          style={{ width: `${pourcentage}%` }}
                        />
                        <span>Reste {nombre(stock)} / {nombre(total)} ({pourcentage} %)</span>
                      </div>
                    ) : (
                      <p className="stock-etat-info">Le total après cet ajout n'était pas encore enregistré. Il le sera au prochain ajout.</p>
                    )}
                  </>
                ) : (
                  <p className="stock-etat-info">Aucun réapprovisionnement enregistré pour ce produit.</p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="page-card">
        <div className="section-head">
          <div>
            <h2>Historique des mouvements</h2>
            <p>Suivi des entrées, sorties et ajustements de stock.</p>
          </div>
        </div>

        {loading ? (
          <p>Chargement des mouvements...</p>
        ) : mouvements.length === 0 ? (
          <p>Aucun mouvement de stock enregistré pour le moment.</p>
        ) : (
          <>
            <div className="table-wrap stock-table-desktop">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Produit</th>
                    <th>Référence</th>
                    <th>Type</th>
                    <th>Quantité</th>
                    <th>Stock avant → après</th>
                    <th>Note</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {mouvements.map((mouvement) => (
                    <tr key={mouvement.id}>
                      <td>{mouvement.produits?.nom || '-'}</td>
                      <td>{mouvement.produits?.reference || '-'}</td>
                      <td>{formatTypeMouvement(mouvement.type_mouvement)}</td>
                      <td>{mouvement.quantite ?? 0}</td>
                      <td><strong>{formatStockAvantApres(mouvement)}</strong></td>
                      <td>{mouvement.note || '-'}</td>
                      <td>{formatDate(mouvement.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="stock-mobile-list">
              {mouvements.map((mouvement) => (
                <article key={mouvement.id} className="mobile-stock-card">
                  <div className="mobile-stock-head">
                    <div className="mobile-stock-head-text">
                      <h3>{mouvement.produits?.nom || 'Produit'}</h3>
                      <p>Réf : {mouvement.produits?.reference || '-'}</p>
                    </div>

                    <div className={`stock-type-badge ${mouvement.type_mouvement || ''}`}>
                      {formatTypeMouvement(mouvement.type_mouvement)}
                    </div>
                  </div>

                  <div className="mobile-stock-grid">
                    <div className="mobile-stock-item">
                      <span>Quantité</span>
                      <strong>{mouvement.quantite ?? 0}</strong>
                    </div>

                    <div className="mobile-stock-item">
                      <span>Date</span>
                      <strong>{formatDate(mouvement.created_at)}</strong>
                    </div>

                    <div className="mobile-stock-item">
                      <span>Stock avant → après</span>
                      <strong>{formatStockAvantApres(mouvement)}</strong>
                    </div>

                    <div className="mobile-stock-item mobile-stock-item-full">
                      <span>Note</span>
                      <strong>{mouvement.note || '-'}</strong>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </>
  );
}