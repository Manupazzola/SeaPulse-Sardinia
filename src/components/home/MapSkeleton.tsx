/** Placeholder mostrato mentre la mappa/i dati caricano — mai uno schermo vuoto (brief HOME). */
export function MapSkeleton() {
  return (
    <div className="absolute inset-0 bg-neutral-100 animate-pulse flex items-center justify-center">
      <span className="text-sm text-neutral-400">Carico la mappa…</span>
    </div>
  );
}
