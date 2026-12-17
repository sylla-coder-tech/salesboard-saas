import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import Pagination from '../../../components/Pagination';
import { usePagination } from '../../../hooks/usePagination';
import {
  addProduit,
  deleteProduit,
  getProduits,
  updateProduit,
} from '../services/produitsService';
import PhotosProduit from '../components/PhotosProduit';
import {
  enregistrerPublicationProduit,
  getBoutiqueProduits,
  getMyBoutique,
} from '../../boutique/services/boutiqueService';

function formatGNF(value) {
  return new Intl.NumberFormat('fr-FR').format(Number(value || 0)) + ' GNF';
}

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleDateString('fr-FR');
}

const initialForm = {
  reference: '',
  nom: '',
  prixUnitaire: '',
  stock: '',
  description: '',
  categorie: '',
  photos: [],
  // Boutique en ligne
  publie: true,
  prixBoutique: '',
  prixAvantPromo: '',
};


// Photos existantes d'un produit, dans l'ordre (principale en premier)
function photosDuProduit(produit) {
  return [produit.image_url, ...(produit.images || [])].filter(Boolean).map((url) => ({ url }));
}

export default function ProduitsPage() {
  const { profile } = useOutletContext();
  const role = String(profile?.role || '').toLowerCase();
  const canManage = role === 'owner' || role === 'admin';

  const [loading, setLoading] = useState(true);
  const [produits, setProduits] = useState([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState('');

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [produitToDelete, setProduitToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Filtrage
  const filteredProduits = useMemo(() => {
    if (!search.trim()) return produits;
    const q = search.toLowerCase();
    return produits.filter(
      (p) =>
        (p.nom || '').toLowerCase().includes(q) ||
        (p.reference || '').toLowerCase().includes(q)
    );
  }, [produits, search]);

  // Pagination
  const pagination = usePagination(filteredProduits, 15);

  // Catégories déjà utilisées (suggestions dans le formulaire)
  const categoriesExistantes = useMemo(
    () => [...new Set(produits.map((p) => (p.categorie || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')),
    [produits]
  );

  async function loadProduits() {
    try {
      setLoading(true);
      setError('');
      const data = await getProduits();
      setProduits(data || []);
    } catch (err) {
      setError(err.message || 'Erreur lors du chargement des produits');
    } finally {
      setLoading(false);
    }
  }

  // Boutique en ligne : produits publiés et leurs prix
  const [boutique, setBoutique] = useState(null);
  const [publications, setPublications] = useState({});

  async function loadPublications() {
    try {
      const b = await getMyBoutique();
      setBoutique(b);
      if (!b) return;
      const actifs = await getBoutiqueProduits(b.id);
      const map = {};
      actifs.forEach((p) => { map[p.id] = { prix_vente: p.prix_vente, prix_barre: p.prix_barre }; });
      setPublications(map);
    } catch {
      /* boutique indisponible : le formulaire fonctionne sans */
    }
  }

  useEffect(() => {
    loadProduits();
    if (canManage) loadPublications();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function resetForm() {
    setForm(initialForm);
    setEditingId(null);
  }

  function handleChange(e) {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  function handleEdit(produit) {
    setEditingId(produit.id);
    setSuccessMsg('');
    setError('');
    setForm({
      reference: produit.reference || '',
      nom: produit.nom || '',
      prixUnitaire: produit.prixUnitaire ?? '',
      stock: produit.stock ?? '',
      description: produit.description || '',
      categorie: produit.categorie || '',
      photos: photosDuProduit(produit),
      publie: Boolean(publications[produit.id]),
      prixBoutique: publications[produit.id]?.prix_vente ?? '',
      prixAvantPromo: publications[produit.id]?.prix_barre ?? '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openDeleteModal(produit) {
    setProduitToDelete(produit);
    setDeleteModalOpen(true);
    setError('');
    setSuccessMsg('');
  }

  function closeDeleteModal() {
    if (deleting) return;
    setDeleteModalOpen(false);
    setProduitToDelete(null);
  }

  async function confirmDelete() {
    if (!produitToDelete) return;

    try {
      setDeleting(true);
      setError('');
      setSuccessMsg('');

      await deleteProduit(produitToDelete.id);

      if (editingId === produitToDelete.id) {
        resetForm();
      }

      setSuccessMsg('Produit supprimé avec succès.');
      closeDeleteModal();
      await loadProduits();
    } catch (err) {
      setError(err.message || 'Erreur lors de la suppression du produit');
    } finally {
      setDeleting(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccessMsg('');

    // Le prix avant promo doit être plus élevé que le prix affiché en boutique
    const prixAffiche = Number(form.prixBoutique || form.prixUnitaire || 0);
    if (boutique && form.publie && form.prixAvantPromo && Number(form.prixAvantPromo) <= prixAffiche) {
      setError(`Le prix avant promo doit être plus élevé que le prix affiché en boutique (${formatGNF(prixAffiche)}).`);
      setSubmitting(false);
      return;
    }

    try {
      const produit = editingId
        ? await updateProduit(editingId, form)
        : await addProduit(form);

      // Publication dans la boutique en ligne
      if (boutique && produit?.id) {
        const etaitPublie = Boolean(publications[produit.id]);
        if (form.publie || etaitPublie) {
          await enregistrerPublicationProduit(boutique, produit.id, {
            publie: form.publie,
            prixVente: form.prixBoutique,
            prixBarre: form.prixAvantPromo,
          });
        }
      }

      const enLigne = boutique && form.publie ? ' et publié dans votre boutique' : '';
      setSuccessMsg(editingId ? `Produit modifié${enLigne}.` : `Produit ajouté${enLigne}.`);

      resetForm();
      await Promise.all([loadProduits(), loadPublications()]);
    } catch (err) {
      setError(err.message || 'Erreur lors de l\u2019enregistrement du produit');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {canManage ? (
      <section className="page-card">
        <div className="section-head">
          <div>
            <h2>{editingId ? 'Modifier le produit' : 'Ajouter un produit'}</h2>
            <p>
              {editingId
                ? 'Modifiez les informations du produit sélectionné.'
                : 'Ajoutez un nouveau produit dans le stock de votre entreprise.'}
            </p>
          </div>
        </div>

        <form className="product-form-grid produits-form-grid" onSubmit={handleSubmit}>
          <div className="produits-form-block produits-form-block-full">
            <div className="produits-block-title">Informations produit</div>

            <div className="produits-form-inner-grid">
              <div className="form-group">
                <label>Référence</label>
                <input
                  type="text"
                  name="reference"
                  placeholder="Ex: PRD-001"
                  value={form.reference}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-group">
                <label>Nom du produit</label>
                <input
                  type="text"
                  name="nom"
                  placeholder="Ex: Riz 25kg"
                  value={form.nom}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-group">
                <label>Prix unitaire (GNF)</label>
                <input
                  type="number"
                  name="prixUnitaire"
                  placeholder="Ex: 350000"
                  value={form.prixUnitaire}
                  onChange={handleChange}
                  min="0"
                  required
                />
              </div>

              <div className="form-group">
                <label>Stock initial / actuel</label>
                <input
                  type="number"
                  name="stock"
                  placeholder="Ex: 10"
                  value={form.stock}
                  onChange={handleChange}
                  min="0"
                  required
                />
              </div>

              <div className="form-group">
                <label>Catégorie (optionnel)</label>
                <input
                  type="text"
                  name="categorie"
                  placeholder="Ex: Montres homme"
                  value={form.categorie}
                  onChange={handleChange}
                  list="categories-produits"
                  maxLength={60}
                />
                <datalist id="categories-produits">
                  {categoriesExistantes.map((c) => <option key={c} value={c} />)}
                </datalist>
              </div>

              <div className="form-group produits-description-field">
                <label>Description pour la boutique (optionnel)</label>
                <textarea
                  name="description"
                  placeholder="Ex: Bracelet en acier inoxydable, étanche 30 m, garantie 6 mois…"
                  value={form.description}
                  onChange={handleChange}
                  rows={4}
                  maxLength={2000}
                />
                <small className="produits-champ-aide">{form.description.length} / 2000 caractères</small>
              </div>
            </div>
          </div>

          <div className="produits-form-block produits-form-block-full">
            <div className="produits-block-title">Boutique en ligne</div>

            {boutique ? (
              <div className="produits-boutique-bloc">
                <label className="produits-boutique-publier">
                  <input
                    type="checkbox"
                    checked={form.publie}
                    onChange={(e) => setForm((prev) => ({ ...prev, publie: e.target.checked }))}
                  />
                  Afficher ce produit dans ma boutique en ligne
                </label>

                {form.publie && (
                  <>
                    <div className="produits-boutique-prix">
                      <div className="form-group">
                        <label>Prix public en boutique (optionnel)</label>
                        <input
                          type="number"
                          name="prixBoutique"
                          min="0"
                          placeholder={form.prixUnitaire ? `Par défaut : ${formatGNF(form.prixUnitaire)}` : 'Par défaut : prix unitaire'}
                          value={form.prixBoutique}
                          onChange={handleChange}
                        />
                      </div>
                      <div className="form-group">
                        <label>Prix avant promo, affiché barré (optionnel)</label>
                        <input
                          type="number"
                          name="prixAvantPromo"
                          min="0"
                          placeholder="Laissez vide s'il n'y a pas de promo"
                          value={form.prixAvantPromo}
                          onChange={handleChange}
                        />
                      </div>
                    </div>
                    {(() => {
                      const affiche = Number(form.prixBoutique || form.prixUnitaire || 0);
                      const barre = Number(form.prixAvantPromo || 0);
                      if (!affiche) return null;
                      const remise = barre > affiche ? Math.round((1 - affiche / barre) * 100) : 0;
                      return (
                        <p className="produits-boutique-apercu">
                          Affiché en boutique :{' '}
                          {remise > 0 && <><s>{formatGNF(barre)}</s>{' '}</>}
                          {formatGNF(affiche)}
                          {remise > 0 && <strong> −{remise} %</strong>}
                        </p>
                      );
                    })()}
                  </>
                )}
              </div>
            ) : (
              <p className="produits-boutique-apercu">
                Vous n'avez pas encore de boutique en ligne. Créez-la depuis la page <strong>Ma boutique</strong> pour y vendre vos produits.
              </p>
            )}
          </div>

          <div className="produits-form-block produits-form-block-full">
            <div className="produits-block-title">Photos du produit</div>

            <PhotosProduit
              photos={form.photos}
              onChange={(photos) => setForm((prev) => ({ ...prev, photos }))}
              disabled={submitting}
            />
          </div>

          {error ? <p className="error-text">{error}</p> : null}
          {successMsg ? <p className="success-text">{successMsg}</p> : null}

          <div className="form-actions form-actions-row">
            <button className="primary-btn" type="submit" disabled={submitting}>
              {submitting
                ? editingId
                  ? 'Modification...'
                  : 'Ajout...'
                : editingId
                ? 'Enregistrer les modifications'
                : 'Ajouter le produit'}
            </button>

            {editingId ? (
              <button
                className="secondary-outline-btn"
                type="button"
                onClick={resetForm}
              >
                Annuler
              </button>
            ) : null}
          </div>
        </form>
      </section>
      ) : null}

      <section className="page-card">
        <div className="section-head">
          <div>
            <h2>Produits</h2>
            <p>Liste des produits enregistrés pour votre entreprise.</p>
          </div>
        </div>

        <div className="list-toolbar">
          <div className="search-input-wrap">
            <Search size={16} className="search-input-icon" />
            <input
              type="text"
              placeholder="Rechercher par nom ou référence..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); pagination.resetPage(); }}
            />
          </div>
          <span className="list-count-badge">
            {filteredProduits.length} produit{filteredProduits.length !== 1 ? 's' : ''}
          </span>
        </div>

        {loading ? (
          <p>Chargement des produits...</p>
        ) : produits.length === 0 ? (
          <p>Aucun produit enregistré pour le moment.</p>
        ) : filteredProduits.length === 0 ? (
          <p>Aucun produit ne correspond à votre recherche.</p>
        ) : (
          <>
            <div className="table-wrap produits-table-desktop">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Image</th>
                    <th>Référence</th>
                    <th>Nom</th>
                    <th>Prix unitaire</th>
                    <th>Stock</th>
                    <th>Date</th>
                    {canManage ? <th>Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {pagination.paginatedItems.map((produit) => (
                    <tr key={produit.id}>
                      <td>
                        {produit.image_url ? (
                          <img
                            src={produit.image_url}
                            alt={produit.nom || 'Produit'}
                            className="product-thumb"
                          />
                        ) : (
                          <div className="product-thumb placeholder">IMG</div>
                        )}
                      </td>
                      <td>{produit.reference || '-'}</td>
                      <td>
                        {produit.nom || '-'}
                        {publications[produit.id] && <span className="produits-badge-en-ligne" title="Publié dans la boutique en ligne">En ligne</span>}
                      </td>
                      <td>{formatGNF(produit.prixUnitaire)}</td>
                      <td>{produit.stock ?? 0}</td>
                      <td>{formatDate(produit.created_at)}</td>
                      {canManage ? (
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="table-action-btn edit"
                            onClick={() => handleEdit(produit)}
                          >
                            Modifier
                          </button>
                          <button
                            type="button"
                            className="table-action-btn delete"
                            onClick={() => openDeleteModal(produit)}
                          >
                            Supprimer
                          </button>
                        </div>
                      </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="produits-mobile-list">
              {pagination.paginatedItems.map((produit) => (
                <article key={produit.id} className="mobile-produit-card">
                  <div className="mobile-produit-head">
                    <div className="mobile-produit-thumb-wrap">
                      {produit.image_url ? (
                        <img
                          src={produit.image_url}
                          alt={produit.nom || 'Produit'}
                          className="mobile-produit-thumb"
                        />
                      ) : (
                        <div className="mobile-produit-thumb placeholder">IMG</div>
                      )}
                    </div>

                    <div className="mobile-produit-head-text">
                      <h3>{produit.nom || 'Produit'}</h3>
                      <p>Réf : {produit.reference || '-'}</p>
                    </div>
                  </div>

                  <div className="mobile-produit-grid">
                    <div className="mobile-produit-item">
                      <span>Prix unitaire</span>
                      <strong>{formatGNF(produit.prixUnitaire)}</strong>
                    </div>

                    <div className="mobile-produit-item">
                      <span>Stock</span>
                      <strong>{produit.stock ?? 0}</strong>
                    </div>

                    <div className="mobile-produit-item mobile-produit-item-full">
                      <span>Date</span>
                      <strong>{formatDate(produit.created_at)}</strong>
                    </div>
                  </div>

                  <div className="mobile-produit-actions">
                    {canManage ? (
                      <>
                        <button
                          type="button"
                          className="table-action-btn edit"
                          onClick={() => handleEdit(produit)}
                        >
                          Modifier
                        </button>

                        <button
                          type="button"
                          className="table-action-btn delete"
                          onClick={() => openDeleteModal(produit)}
                        >
                          Supprimer
                        </button>
                      </>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>

            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              totalItems={filteredProduits.length}
              pageSize={pagination.pageSize}
              onPrev={pagination.prevPage}
              onNext={pagination.nextPage}
              onGoTo={pagination.goToPage}
            />
          </>
        )}
      </section>

      {deleteModalOpen ? (
        <div className="confirm-modal-overlay" onClick={closeDeleteModal}>
          <div className="confirm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-modal-badge">Confirmation</div>

            <h3>Supprimer ce produit ?</h3>

            <p>
              Vous êtes sur le point de supprimer{' '}
              <strong>{produitToDelete?.nom || 'ce produit'}</strong>.
              Cette action ne pourra pas être annulée.
            </p>

            <div className="confirm-modal-actions">
              <button
                type="button"
                className="secondary-outline-btn"
                onClick={closeDeleteModal}
                disabled={deleting}
              >
                Annuler
              </button>

              <button
                type="button"
                className="danger-btn"
                onClick={confirmDelete}
                disabled={deleting}
              >
                {deleting ? 'Suppression...' : 'Oui, supprimer'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
