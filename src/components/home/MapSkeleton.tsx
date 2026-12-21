import { t } from "@/lib/i18n/t";
import { LogoMark } from "@/components/ui/Logo";
import { MAP_SEA_COLOR, photoPlacement, SAT_COVERAGE_BOUNDS, SKELETON_PHOTO_SRC } from "@/lib/home/basemap";

/** Dove la mappa disegnerà l'isola all'apertura (pixel dal centro dello schermo). */
const PHOTO = photoPlacement(SAT_COVERAGE_BOUNDS);

/**
 * Placeholder mostrato mentre la mappa/i dati caricano — mai uno schermo vuoto (brief HOME).
 * Sotto, la foto statica dell'isola (23 KB, nell'HTML: su 4G arriva prima di MapLibre)
 * esattamente dove la mappa la disegnerà; sopra, logo e "Carico la mappa…". Solo il
 * fondo: nessun dato meteo, nessun colore inventato.
 *
 * `unsupported`: la mappa non può partire (browser senza WebGL, v. MapView). Stessa
 * foto, ma al posto del caricamento un messaggio chiaro invece della pagina d'errore.
 */
export function MapSkeleton({ unsupported = false }: { unsupported?: boolean } = {}) {
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ backgroundColor: MAP_SEA_COLOR }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- file statico già ottimizzato (scripts/build-skeleton-photo.mts), next/image non serve */}
      <img
        src={SKELETON_PHOTO_SRC}
        alt=""
        aria-hidden
        fetchPriority="high"
        loading="eager"
        draggable={false}
        className="pointer-events-none absolute max-w-none select-none"
        style={{
          left: `calc(50% + ${PHOTO.left.toFixed(1)}px)`,
          top: `calc(50% + ${PHOTO.top.toFixed(1)}px)`,
          width: `${PHOTO.width.toFixed(1)}px`,
          height: `${PHOTO.height.toFixed(1)}px`,
        }}
      />
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-line bg-panel/85 px-6 py-5 shadow-[var(--sp-shadow-float)] backdrop-blur">
          <LogoMark height={56} />
          {unsupported ? (
            <div role="alert" className="flex max-w-72 flex-col items-center gap-1 text-center">
              <span className="text-title font-semibold text-ink">{t("map.unsupported.title")}</span>
              <span className="text-body text-ink-2">{t("map.unsupported.hint")}</span>
            </div>
          ) : (
            <span className="flex items-center gap-2 text-body text-ink-2">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-soft" />
              {t("map.loading")}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
