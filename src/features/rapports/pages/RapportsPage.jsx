import { useEffect, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Trophy,
  Star,
  Percent,
  ShoppingBasket,
} from 'lucide-react';
import { getRapportGlobal } from '../services/rapportsService';
import { useAuthContextData } from '../../auth/services/useAuthContext';

function formatGNF(value) {
  return new Intl.NumberFormat('fr-FR').format(Number(value || 0)) + ' GNF';
}

const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });
function formatCompact(value) {
  return compact.format(Number(value || 0));
}

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleDateString('fr-FR');
}

function formatStatut(statut) {
  if (statut === 'payee') return 'Payée';
  if (statut === 'en_attente') return 'En attente';
  if (statut === 'livree') return 'Livrée';
  return statut || '-';
}

function isoJour(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const periodOptions = [
  { value: 'today', label: "Aujourd'hui" },
  { value: '7days', label: '7 derniers jours' },
  { value: '30days', label: '30 derniers jours' },
  { value: 'month', label: 'Ce mois' },
  { value: 'lastmonth', label: 'Mois dernier' },
  { value: 'year', label: 'Cette année' },
  { value: 'custom', label: 'Dates personnalisées' },
];

function libellePeriode(rapport) {
  if (!rapport) return '-';
  if (rapport.period === 'custom') return `Du ${formatDate(rapport.start)} au ${formatDate(rapport.end)}`;
  return periodOptions.find((item) => item.value === rapport.period)?.label || '-';
}

const COULEURS = { ventes: '#2563eb', depenses: '#f97316', benefice: '#15803d' };

/* Badge d'évolution ; pour les dépenses, une hausse est mauvaise */
function Tendance({ valeur, inverse = false }) {
  if (valeur === null || valeur === undefined) {
    return <span className="rpt-trend neutre">Nouveau</span>;
  }
  if (valeur === 0) {
    return (
      <span className="rpt-trend neutre">
        <Minus size={14} aria-hidden="true" /> Stable
      </span>
    );
  }
  const hausse = valeur > 0;
  const bon = inverse ? !hausse : hausse;
  const Icone = hausse ? TrendingUp : TrendingDown;
  return (
    <span className={`rpt-trend ${bon ? 'bon' : 'mauvais'}`}>
      <Icone size={14} aria-hidden="true" /> {hausse ? '+' : ''}
      {valeur} %
    </span>
  );
}

function InfoBulle({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rpt-tooltip">
      <strong>{label}</strong>
      {payload.map((item) => (
        <div key={item.dataKey} className="rpt-tooltip-row">
          <span className="rpt-dot" style={{ background: item.color }} />
          <span>{item.name}</span>
          <b>{formatGNF(item.value)}</b>
        </div>
      ))}
    </div>
  );
}

export default function RapportsPage() {
  const { entreprise } = useAuthContextData();
  const [period, setPeriod] = useState('30days');
  const [debut, setDebut] = useState(() => isoJour(Date.now() - 29 * 86400000));
  const [fin, setFin] = useState(() => isoJour(Date.now()));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rapport, setRapport] = useState(null);
  const requete = useRef(0);

  useEffect(() => {
    if (period === 'custom' && (!debut || !fin)) return undefined;
    const id = ++requete.current;
    let annule = false;

    (async () => {
      try {
        setLoading(true);
        setError('');
        const data = await getRapportGlobal(period, debut, fin);
        // On ignore une réponse arrivée après un changement de période
        if (!annule && id === requete.current) setRapport(data);
      } catch (err) {
        if (!annule) setError(err.message || 'Erreur lors du chargement du rapport');
      } finally {
        if (!annule && id === requete.current) setLoading(false);
      }
    })();

    return () => { annule = true; };
  }, [period, debut, fin]);

  function handlePrint() {
    window.print();
  }

  function exportRapportCSV() {
    if (!rapport) return;

    const rows = [
      ['Entreprise', entreprise?.nom || 'Entreprise'],
      ['Période', libellePeriode(rapport)],
      ['Début', new Date(rapport.start).toLocaleDateString('fr-FR')],
      ['Fin', new Date(rapport.end).toLocaleDateString('fr-FR')],
      ['', ''],
      ['RÉSUMÉ GÉNÉRAL', ''],
      ['Indicateur', 'Valeur'],
      ['Chiffre d’affaires', rapport.stats.chiffreAffaires],
      ['Ventes encaissées', rapport.stats.ventesEncaissees],
      ['Coût total des ventes', rapport.stats.coutTotalVentes],
      ['Bénéfice net des ventes', rapport.stats.beneficeNetVentes],
      ['Frais de livraison', rapport.stats.totalLivraison],
      ['Total dépenses', rapport.stats.totalDepenses],
      ['Caisse nette', rapport.stats.caisseNette],
      ['Crédits en cours', rapport.stats.creditsEnCours],
      ['Remboursements', rapport.stats.totalRemboursements],
      ['Nombre de ventes', rapport.stats.nombreVentes],
      ['Nombre de dépenses', rapport.stats.nombreDepenses],
      ['Nombre de crédits', rapport.stats.nombreCredits],
      ['Panier moyen', rapport.pointsCles.panierMoyen],
      ['Marge moyenne (%)', rapport.pointsCles.margeMoyenne ?? '-'],
      ['', ''],
      ['COMPARAISON', `Période précédente : du ${formatDate(rapport.prevStart)} au ${formatDate(rapport.prevEnd)}`],
      ['Indicateur', 'Période', 'Période précédente', 'Évolution (%)'],
      ['Chiffre d’affaires', rapport.stats.chiffreAffaires, rapport.precedent.chiffreAffaires, rapport.variations.chiffreAffaires ?? '-'],
      ['Bénéfice net des ventes', rapport.stats.beneficeNetVentes, rapport.precedent.beneficeNetVentes, rapport.variations.beneficeNetVentes ?? '-'],
      ['Nombre de ventes', rapport.stats.nombreVentes, rapport.precedent.nombreVentes, rapport.variations.nombreVentes ?? '-'],
      ['Total dépenses', rapport.stats.totalDepenses, rapport.precedent.totalDepenses, rapport.variations.totalDepenses ?? '-'],
      ['', ''],
      ['ÉVOLUTION', '', '', ''],
      [rapport.pointsCles.parMois ? 'Mois' : 'Jour', 'Ventes', 'Dépenses', 'Bénéfice net'],
      ...rapport.series.map((p) => [p.jour, p.ventes, p.depenses, p.benefice]),
      ['', ''],
      ['TOP PRODUITS', '', '', '', '', ''],
      ['Produit', 'Référence', 'Nombre de ventes', 'Chiffre d’affaires', 'Coût total', 'Bénéfice généré'],
      ...rapport.topProduits.map((produit) => [
        produit.nom || '-',
        produit.reference || '-',
        produit.nombre_ventes,
        produit.chiffre_affaires,
        produit.cout_total,
        produit.caisse_generee,
      ]),
      ['', '', '', '', '', ''],
      ['DERNIÈRES VENTES', '', '', '', '', '', '', ''],
      ['Client', 'Produit', 'Total articles', 'Coût total', 'Livraison', 'Total facturé', 'Bénéfice net', 'Date'],
      ...rapport.ventes.map((vente) => [
        [vente.nomClient, vente.prenomClient].filter(Boolean).join(' ') || '-',
        (vente.lignes || []).map((ligne) => ligne.nomProduit).filter(Boolean).join(', ') || '-',
        vente.total_articles || 0,
        vente.cout_total_vente || 0,
        vente.fraisLivraison || 0,
        vente.total_vente || 0,
        vente.benefice || 0,
        vente.dateAchat ? new Date(vente.dateAchat).toLocaleDateString('fr-FR') : '-',
      ]),
    ];

    const csvContent = rows
      .map((row) =>
        row
          .map((cell) => {
            const value = cell ?? '';
            const text = String(value).replace(/"/g, '""');
            return `"${text}"`;
          })
          .join(';')
      )
      .join('\n');

    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `rapport-${rapport.period}-${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const r = rapport;
  const top5 = r
    ? [...r.topProduits].sort((a, b) => b.chiffre_affaires - a.chiffre_affaires).slice(0, 5)
      .map((p) => ({ ...p, court: p.nom.length > 20 ? `${p.nom.slice(0, 19)}…` : p.nom }))
    : [];
  const auMoinsUneDonnee = r ? r.series.some((p) => p.ventes || p.depenses || p.benefice) : false;

  const principaux = r ? [
    { cle: 'chiffreAffaires', label: 'Chiffre d’affaires', valeur: formatGNF(r.stats.chiffreAffaires), prec: formatGNF(r.precedent.chiffreAffaires) },
    { cle: 'beneficeNetVentes', label: 'Bénéfice net des ventes', valeur: formatGNF(r.stats.beneficeNetVentes), prec: formatGNF(r.precedent.beneficeNetVentes) },
    { cle: 'nombreVentes', label: 'Nombre de ventes', valeur: r.stats.nombreVentes, prec: r.precedent.nombreVentes },
    { cle: 'totalDepenses', label: 'Total dépenses', valeur: formatGNF(r.stats.totalDepenses), prec: formatGNF(r.precedent.totalDepenses), inverse: true },
  ] : [];

  const secondaires = r ? [
    { label: 'Ventes encaissées', valeur: formatGNF(r.stats.ventesEncaissees) },
    { label: 'Coût total des ventes', valeur: formatGNF(r.stats.coutTotalVentes) },
    { label: 'Caisse nette', valeur: formatGNF(r.stats.caisseNette), meta: 'Bénéfice + remboursements − dépenses' },
    { label: 'Crédits en cours', valeur: formatGNF(r.stats.creditsEnCours), meta: `${r.stats.nombreCredits} crédit(s) sur la période` },
    { label: 'Remboursements', valeur: formatGNF(r.stats.totalRemboursements) },
    { label: 'Frais de livraison', valeur: formatGNF(r.stats.totalLivraison) },
  ] : [];

  return (
    <>
      <section className="page-card no-print">
        <div className="section-head reports-head-mobile">
          <div>
            <h2>Rapports</h2>
            <p>
              {r
                ? <>{r.period === 'custom' ? 'Dates personnalisées' : libellePeriode(r)} · du {formatDate(r.start)} au {formatDate(r.end)}, comparé au {formatDate(r.prevStart)} – {formatDate(r.prevEnd)}</>
                : 'Analyse synthétique des performances de votre entreprise par période.'}
            </p>
          </div>

          <div className="report-actions-wrap">
            <div className="report-filter-box">
              <label htmlFor="rapport-periode">Période</label>
              <select
                id="rapport-periode"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="report-select"
              >
                {periodOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            {period === 'custom' ? (
              <div className="rpt-dates">
                <div className="report-filter-box rpt-date-box">
                  <label htmlFor="rapport-debut">Du</label>
                  <input id="rapport-debut" type="date" className="report-select" value={debut}
                    max={fin || undefined} onChange={(e) => setDebut(e.target.value)} />
                </div>
                <div className="report-filter-box rpt-date-box">
                  <label htmlFor="rapport-fin">Au</label>
                  <input id="rapport-fin" type="date" className="report-select" value={fin}
                    min={debut || undefined} onChange={(e) => setFin(e.target.value)} />
                </div>
              </div>
            ) : null}

            <button
              className="secondary-outline-btn report-export-btn"
              type="button"
              onClick={exportRapportCSV}
              disabled={!r}
            >
              Export CSV
            </button>

            <button
              className="primary-btn report-print-btn"
              type="button"
              onClick={handlePrint}
              disabled={!r}
            >
              Imprimer le rapport
            </button>
          </div>
        </div>

        {loading ? <p className="rpt-loading">{r ? 'Mise à jour du rapport…' : 'Chargement du rapport...'}</p> : null}
        {error ? <p className="error-text">{error}</p> : null}
      </section>

      {r ? (
        <div className={loading ? 'rpt-body rpt-busy' : 'rpt-body'}>
          <section className="page-card report-print-header print-only">
            <h1>{entreprise?.nom || 'Entreprise'}</h1>
            <p>Rapport : {libellePeriode(r)}</p>
            <p>
              Période du {formatDate(r.start)} au {formatDate(r.end)} (comparée au{' '}
              {formatDate(r.prevStart)} – {formatDate(r.prevEnd)})
            </p>
          </section>

          <section className="rpt-kpi-main">
            {principaux.map((k) => (
              <article key={k.cle} className="kpi-card rpt-kpi">
                <div className="kpi-label">{k.label}</div>
                <div className="kpi-value">{k.valeur}</div>
                <div className="rpt-kpi-foot">
                  <Tendance valeur={r.variations[k.cle]} inverse={k.inverse} />
                  <span>avant : {k.prec}</span>
                </div>
              </article>
            ))}
          </section>

          <section className="rpt-kpi-small">
            {secondaires.map((k) => (
              <article key={k.label} className="rpt-mini">
                <span>{k.label}</span>
                <strong>{k.valeur}</strong>
                {k.meta ? <small>{k.meta}</small> : null}
              </article>
            ))}
          </section>

          <section className="rpt-grid">
            <article className="page-card rpt-chart-card">
              <div className="rpt-card-head">
                <h3>Ventes, dépenses et bénéfice</h3>
                <p>{r.pointsCles.parMois ? 'Par mois' : 'Par jour'}, en GNF</p>
              </div>
              {auMoinsUneDonnee ? (
                <div className="rpt-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={r.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="#eef2f7" />
                      <XAxis dataKey="jour" tickLine={false} axisLine={false} fontSize={12}
                        minTickGap={12} tick={{ fill: '#667085' }} />
                      <YAxis tickFormatter={formatCompact} tickLine={false} axisLine={false}
                        width={52} fontSize={12} tick={{ fill: '#667085' }} />
                      <Tooltip content={<InfoBulle />} cursor={{ fill: 'rgba(37, 99, 235, 0.06)' }} />
                      <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }}
                        itemSorter={(item) => ['Ventes', 'Dépenses', 'Bénéfice net'].indexOf(item.value)} />
                      <Bar dataKey="ventes" name="Ventes" fill={COULEURS.ventes} radius={[6, 6, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="depenses" name="Dépenses" fill={COULEURS.depenses} radius={[6, 6, 0, 0]} maxBarSize={28} />
                      <Line type="monotone" dataKey="benefice" name="Bénéfice net" stroke={COULEURS.benefice}
                        strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="rpt-empty">Aucune vente ni dépense sur cette période.</p>
              )}
            </article>

            <article className="page-card rpt-points">
              <div className="rpt-card-head">
                <h3>Points clés</h3>
                <p>Calculés automatiquement</p>
              </div>
              <ul>
                <li>
                  <span className="rpt-ico"><Trophy size={18} aria-hidden="true" /></span>
                  <div>
                    <small>{r.pointsCles.parMois ? 'Meilleur mois' : 'Meilleur jour'}</small>
                    <strong>
                      {r.pointsCles.meilleurPoint
                        ? `${r.pointsCles.meilleurPoint.jour} · ${formatGNF(r.pointsCles.meilleurPoint.ventes)}`
                        : 'Aucune vente'}
                    </strong>
                  </div>
                </li>
                <li>
                  <span className="rpt-ico"><Star size={18} aria-hidden="true" /></span>
                  <div>
                    <small>Produit star</small>
                    <strong>
                      {r.pointsCles.produitStar
                        ? `${r.pointsCles.produitStar.nom} · ${formatGNF(r.pointsCles.produitStar.chiffre_affaires)}`
                        : '-'}
                    </strong>
                  </div>
                </li>
                <li>
                  <span className="rpt-ico"><Percent size={18} aria-hidden="true" /></span>
                  <div>
                    <small>Marge moyenne</small>
                    <strong>{r.pointsCles.margeMoyenne === null ? '-' : `${r.pointsCles.margeMoyenne} % du chiffre d’affaires`}</strong>
                  </div>
                </li>
                <li>
                  <span className="rpt-ico"><ShoppingBasket size={18} aria-hidden="true" /></span>
                  <div>
                    <small>Panier moyen</small>
                    <strong>{formatGNF(r.pointsCles.panierMoyen)} par vente</strong>
                  </div>
                </li>
              </ul>
            </article>
          </section>

          {top5.length ? (
            <section className="page-card rpt-chart-card no-print">
              <div className="rpt-card-head">
                <h3>5 meilleurs produits</h3>
                <p>Par chiffre d’affaires et quantité vendue</p>
              </div>
              <div className="rpt-chart rpt-chart-top" style={{ height: 56 + top5.length * 44 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={top5} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid horizontal={false} stroke="#eef2f7" />
                    <XAxis type="number" tickFormatter={formatCompact} tickLine={false} axisLine={false}
                      fontSize={12} tick={{ fill: '#667085' }} />
                    <YAxis type="category" dataKey="court" width={160} tickLine={false} axisLine={false}
                      fontSize={12} tick={{ fill: '#0f172a' }} />
                    <Tooltip
                      cursor={{ fill: 'rgba(37, 99, 235, 0.06)' }}
                      formatter={(value, _n, item) => [`${formatGNF(value)} · ${item.payload.quantite_vendue} vendu(s)`, 'Chiffre d’affaires']}
                      labelFormatter={(_l, items) => items?.[0]?.payload?.nom || ''}
                    />
                    <Bar dataKey="chiffre_affaires" name="Chiffre d’affaires" fill={COULEURS.ventes}
                      radius={[0, 6, 6, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          ) : null}

          <section className="page-card">
            <div className="section-head">
              <div>
                <h2>Top produits</h2>
                <p>Produits les plus performants sur la période sélectionnée.</p>
              </div>
            </div>

            {rapport.topProduits.length === 0 ? (
              <p>Aucun produit vendu sur cette période.</p>
            ) : (
              <>
                <div className="table-wrap rapports-table-desktop">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Produit</th>
                        <th>Référence</th>
                        <th>Nombre de ventes</th>
                        <th>Chiffre d’affaires</th>
                        <th>Coût total</th>
                        <th>Bénéfice généré</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rapport.topProduits.slice(0, 10).map((produit) => (
                        <tr key={produit.produit_id}>
                          <td>{produit.nom || '-'}</td>
                          <td>{produit.reference || '-'}</td>
                          <td>{produit.nombre_ventes}</td>
                          <td>{formatGNF(produit.chiffre_affaires)}</td>
                          <td>{formatGNF(produit.cout_total)}</td>
                          <td>{formatGNF(produit.caisse_generee)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rapports-mobile-list">
                  {rapport.topProduits.slice(0, 10).map((produit) => (
                    <article key={produit.produit_id} className="mobile-report-card">
                      <div className="mobile-report-head">
                        <div className="mobile-report-head-text">
                          <h3>{produit.nom || 'Produit'}</h3>
                          <p>Réf : {produit.reference || '-'}</p>
                        </div>
                      </div>

                      <div className="mobile-report-grid">
                        <div className="mobile-report-item">
                          <span>Ventes</span>
                          <strong>{produit.nombre_ventes}</strong>
                        </div>

                        <div className="mobile-report-item">
                          <span>Chiffre d’affaires</span>
                          <strong>{formatGNF(produit.chiffre_affaires)}</strong>
                        </div>

                        <div className="mobile-report-item">
                          <span>Coût total</span>
                          <strong>{formatGNF(produit.cout_total)}</strong>
                        </div>

                        <div className="mobile-report-item mobile-report-item-full">
                          <span>Bénéfice généré</span>
                          <strong>{formatGNF(produit.caisse_generee)}</strong>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>

          <section className="page-card">
            <div className="section-head">
              <div>
                <h2>Dernières ventes de la période</h2>
                <p>Vue rapide des ventes prises en compte dans le rapport.</p>
              </div>
            </div>

            {rapport.ventes.length === 0 ? (
              <p>Aucune vente sur cette période.</p>
            ) : (
              <>
                <div className="table-wrap rapports-table-desktop">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Client</th>
                        <th>Produit(s)</th>
                        <th>Total articles</th>
                        <th>Coût total</th>
                        <th>Livraison</th>
                        <th>Total facturé</th>
                        <th>Bénéfice net</th>
                        <th>Statut</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rapport.ventes.slice(0, 10).map((vente) => (
                        <tr key={vente.id}>
                          <td>
                            {[vente.nomClient, vente.prenomClient].filter(Boolean).join(' ') || '-'}
                          </td>
                          <td>
                            {(vente.lignes || [])
                              .map((ligne) => ligne.nomProduit)
                              .filter(Boolean)
                              .join(', ') || '-'}
                          </td>
                          <td>{formatGNF(vente.total_articles)}</td>
                          <td>{formatGNF(vente.cout_total_vente)}</td>
                          <td>{formatGNF(vente.fraisLivraison)}</td>
                          <td>{formatGNF(vente.total_vente)}</td>
                          <td>{formatGNF(vente.benefice)}</td>
                          <td>{formatStatut(vente.statut)}</td>
                          <td>{formatDate(vente.dateAchat)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rapports-mobile-list">
                  {rapport.ventes.slice(0, 10).map((vente) => (
                    <article key={vente.id} className="mobile-report-card">
                      <div className="mobile-report-head">
                        <div className="mobile-report-head-text">
                          <h3>
                            {(vente.lignes || [])
                              .map((ligne) => ligne.nomProduit)
                              .filter(Boolean)
                              .join(', ') || 'Produit'}
                          </h3>
                          <p>{[vente.nomClient, vente.prenomClient].filter(Boolean).join(' ') || '-'}</p>
                        </div>

                        <div className={`sale-status-badge ${vente.statut || ''}`}>
                          {formatStatut(vente.statut)}
                        </div>
                      </div>

                      <div className="mobile-report-grid">
                        <div className="mobile-report-item">
                          <span>Total articles</span>
                          <strong>{formatGNF(vente.total_articles)}</strong>
                        </div>

                        <div className="mobile-report-item">
                          <span>Coût total</span>
                          <strong>{formatGNF(vente.cout_total_vente)}</strong>
                        </div>

                        <div className="mobile-report-item">
                          <span>Livraison</span>
                          <strong>{formatGNF(vente.fraisLivraison)}</strong>
                        </div>

                        <div className="mobile-report-item">
                          <span>Total facturé</span>
                          <strong>{formatGNF(vente.total_vente)}</strong>
                        </div>

                        <div className="mobile-report-item">
                          <span>Bénéfice net</span>
                          <strong>{formatGNF(vente.benefice)}</strong>
                        </div>

                        <div className="mobile-report-item">
                          <span>Date</span>
                          <strong>{formatDate(vente.dateAchat)}</strong>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      ) : null}
    </>
  );
}
