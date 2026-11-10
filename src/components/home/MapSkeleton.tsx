import { t } from "@/lib/i18n/t";
import { LogoMark } from "@/components/ui/Logo";

/** Placeholder mostrato mentre la mappa/i dati caricano — mai uno schermo vuoto (brief HOME). */
export function MapSkeleton() {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-surface">
      {/* Isobate stilizzate: riempiono il vuoto senza fingere dati */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.16]"
        viewBox="0 0 390 700"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
      >
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path
            key={i}
            d={`M-40 ${120 + i * 90} Q 100 ${60 + i * 90} 195 ${120 + i * 90} T 430 ${120 + i * 90}`}
            fill="none"
            stroke="#1795b3"
            strokeWidth="1.5"
          />
        ))}
      </svg>
      <div className="relative flex flex-col items-center gap-4">
        <LogoMark height={56} />
        <span className="flex items-center gap-2 text-body text-ink-2">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-soft" />
          {t("map.loading")}
        </span>
      </div>
    </div>
  );
}
