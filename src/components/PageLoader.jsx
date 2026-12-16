// Affiché le temps de charger le code d'une page (chargement à la demande).
export function PageLoader() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '40vh', color: '#64748b' }}>
      Chargement…
    </div>
  );
}
