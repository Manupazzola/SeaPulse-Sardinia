"use client";

import { useEffect, useRef, useState } from "react";
import type { HomeSpot } from "@/lib/home/useHomeData";
import { formatHourLabel } from "@/lib/home/hourOffset";
import { useTopSpots } from "@/lib/home/useTopSpots";
import { TOP_SPOTS_LOOKAHEAD_HOURS } from "@/lib/engine/topSpots";
import { formatFixed, t } from "@/lib/i18n/t";

const DOT: Record<"verde" | "giallo", string> = {
  verde: "var(--color-risk-green)",
  giallo: "var(--color-risk-amber)",
};

type Props = {
  spots: HomeSpot[] | null;
  hourOffset: number;
  onSelectSpot: (spot: HomeSpot) => void;
};

/**
 * "🏆 Top spot": pillola in alto sulla mappa, al tocco un pannello con i 3
 * spot migliori all'ora dello slider, una lista sola per tutti (vedi
 * rankTopSpotsCombined: mai un rosso, prima i verdi; "· esperti" se buono solo
 * per il livello esperto). Toccando uno spot si apre la sua scheda.
 */
export function TopSpotsPill({ spots, hourOffset, onSelectSpot }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { top, loading, error } = useTopSpots(hourOffset, open);

  // tap fuori o Esc: si chiude, come gli altri menu dell'app
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const spotById = new Map((spots ?? []).map((s) => [s.id, s]));
  const entries = top ?? [];

  return (
    <div ref={rootRef} className="flex flex-col items-center">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex h-9 items-center gap-1.5 rounded-full border border-line bg-panel/92 px-3.5 text-small font-semibold text-ink shadow-[var(--sp-shadow-float)] backdrop-blur transition-colors hover:bg-card-2"
      >
        <span aria-hidden>🏆</span>
        {t("topSpots.title")}
        <svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden
          className={`text-ink-3 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        >
          <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className="mt-2 w-[min(92vw,340px)] rounded-2xl border border-line bg-panel p-3 shadow-[0_12px_40px_rgb(0_0_0/0.45)]">
          <p className="tabular px-1 text-right text-caption font-medium text-ink-2">{formatHourLabel(hourOffset)}</p>

          {loading ? (
            <p className="px-1 py-3 text-caption text-ink-3">{t("topSpots.loading")}</p>
          ) : error ? (
            <p className="px-1 py-3 text-caption text-risk-red-ink">{t("topSpots.error", { error })}</p>
          ) : entries.length === 0 ? (
            <p className="px-1 py-3 text-small leading-snug text-ink-2">{t("topSpots.none")}</p>
          ) : (
            <ol className="mt-2 flex flex-col gap-1">
              {entries.map((entry, i) => {
                const spot = spotById.get(entry.spotId);
                if (!spot) return null;
                const hoursLabel =
                  entry.goodHours > TOP_SPOTS_LOOKAHEAD_HOURS
                    ? t("topSpots.hoursPlus", { hours: TOP_SPOTS_LOOKAHEAD_HOURS })
                    : t("topSpots.hours", { hours: entry.goodHours });
                return (
                  <li key={entry.spotId}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onSelectSpot(spot);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-card-2"
                    >
                      <span className="tabular w-3 text-small font-semibold text-ink-3">{i + 1}</span>
                      <span
                        aria-label={t(`risk.${entry.color}`)}
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: DOT[entry.color] }}
                      />
                      <span className="min-w-0 flex-1 truncate text-body font-medium text-ink">
                        {spot.name}
                        {/* buono solo per chi ha esperienza: non deve sembrare adatto a chi comincia */}
                        {entry.expertsOnly && <span className="text-label font-normal text-ink-3"> {t("topSpots.expertsOnly")}</span>}
                      </span>
                      <span className="tabular text-caption text-ink-2">
                        {entry.waveHeightM !== null ? `${formatFixed(entry.waveHeightM)} m` : "—"}
                      </span>
                      <span className="tabular w-9 text-right text-label text-ink-3" title={t("topSpots.lastsFor")}>
                        {hoursLabel}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
