"use client";

import { useEffect, useRef, useState } from "react";
import type { HomeSpot } from "@/lib/home/useHomeData";
import { formatHourLabel } from "@/lib/home/hourOffset";
import { useTopSpots } from "@/lib/home/useTopSpots";
import { TOP_SPOTS_LOOKAHEAD_HOURS } from "@/lib/engine/topSpots";
import { RiskDot } from "@/components/ui/RiskDot";
import { LoadError } from "@/components/ui/Notice";
import { formatFixed, t } from "@/lib/i18n/t";
import { rankFavorites, type LevelColors } from "@/lib/home/favorites";
import { SURF_LEVELS, surfLevelLabel } from "@/lib/home/surfLevel";

type Props = {
  spots: HomeSpot[] | null;
  hourOffset: number;
  onSelectSpot: (spot: HomeSpot) => void;
  /** Spot preferiti; null = ospite (niente sezione "I tuoi spot"). */
  favoriteIds: ReadonlySet<number> | null;
  /** Avvisi sui preferiti: già attivi su questo dispositivo, e come aprire le impostazioni (finestra account). */
  alerts?: { on: boolean; onOpen: () => void };
};

/**
 * "🏆 Top spot": pillola in alto sulla mappa, al tocco un pannello con i 3
 * spot migliori all'ora dello slider, una lista sola per tutti (vedi
 * rankTopSpotsCombined: mai un rosso, prima i verdi; "· esperti" se buono solo
 * per il livello esperto). Toccando uno spot si apre la sua scheda.
 * Per i registrati, sopra, "I tuoi spot": tutti i preferiti coi due semafori
 * all'ora dello slider, anche rossi o senza dati (vedi rankFavorites).
 */
export function TopSpotsPill({ spots, hourOffset, onSelectSpot, favoriteIds, alerts }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { top, colorsNow, waveNow, loading, error } = useTopSpots(hourOffset, open);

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
  const favorites = favoriteIds && colorsNow ? rankFavorites(favoriteIds, spots ?? [], colorsNow) : [];
  const select = (spot: HomeSpot) => {
    setOpen(false);
    onSelectSpot(spot);
  };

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
        <div className="mt-2 max-h-[70vh] w-[min(92vw,340px)] overflow-y-auto rounded-2xl border border-line bg-panel p-3 shadow-[0_12px_40px_rgb(0_0_0/0.45)]">
          <p className="tabular px-1 text-right text-caption font-medium text-ink-2">{formatHourLabel(hourOffset)}</p>

          {loading ? (
            <p className="px-1 py-3 text-caption text-ink-3">{t("topSpots.loading")}</p>
          ) : error ? (
            <LoadError className="px-1 py-3" title={t("topSpots.error")} detail={error} />
          ) : (
            <>
              {favoriteIds && (
                <FavoritesSection
                  rows={favorites}
                  empty={favoriteIds.size === 0}
                  waveNow={waveNow}
                  onSelect={select}
                  alerts={
                    alerts && {
                      on: alerts.on,
                      onOpen: () => {
                        setOpen(false);
                        alerts.onOpen();
                      },
                    }
                  }
                />
              )}
              {favoriteIds && (
                <p className="mt-3 border-t border-line px-1 pt-3 type-overline font-medium text-ink-3">
                  {t("topSpots.allIsland")}
                </p>
              )}
              {entries.length === 0 ? (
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
                          onClick={() => select(spot)}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-card-2"
                        >
                          <span className="tabular w-3 text-small font-semibold text-ink-3">{i + 1}</span>
                          <RiskDot color={entry.color} size="sm" labelled />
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
            </>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * "I tuoi spot": una riga per preferito, i due semafori in colonna (Beginner,
 * Surfer) come nella scheda. Ora senza dati = "—", mai un colore inventato.
 */
function FavoritesSection({
  rows,
  empty,
  waveNow,
  onSelect,
  alerts,
}: {
  rows: { spot: HomeSpot; colors: LevelColors }[];
  empty: boolean;
  waveNow: ReadonlyMap<number, number | null> | null;
  onSelect: (spot: HomeSpot) => void;
  alerts?: { on: boolean; onOpen: () => void };
}) {
  return (
    <section className="mt-1">
      <div className="flex items-center gap-2.5 px-2">
        <p className="min-w-0 flex-1 type-overline font-medium text-ink-3">{t("topSpots.favorites")}</p>
        {!empty &&
          SURF_LEVELS.map((level) => (
            <span key={level} aria-hidden className="w-16 text-center type-overline text-ink-3">
              {surfLevelLabel(level)}
            </span>
          ))}
        {!empty && <span className="w-9" aria-hidden />}
      </div>
      {empty ? (
        <p className="px-2 py-2 text-caption leading-snug text-ink-2">{t("topSpots.favoritesEmpty")}</p>
      ) : (
        <ul className="mt-1 flex flex-col gap-1">
          {rows.map(({ spot, colors }) => {
            const wave = waveNow?.get(spot.id) ?? null;
            const levels = SURF_LEVELS.map((level) => {
              const color = colors[level];
              return t("topSpots.levelColor", {
                level: surfLevelLabel(level),
                color: color ? t(`risk.${color}`) : t("common.noData"),
              });
            }).join(", ");
            return (
              <li key={spot.id}>
                <button
                  type="button"
                  onClick={() => onSelect(spot)}
                  aria-label={t("topSpots.favoriteAria", { spot: spot.name, levels })}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-card-2"
                >
                  <span className="min-w-0 flex-1 truncate text-body font-medium text-ink">{spot.name}</span>
                  {SURF_LEVELS.map((level) => {
                    const color = colors[level];
                    return (
                      <span key={level} className="flex w-16 justify-center" aria-hidden>
                        {color ? <RiskDot color={color} size="sm" /> : <span className="text-caption text-ink-3">—</span>}
                      </span>
                    );
                  })}
                  <span className="tabular w-9 text-right text-caption text-ink-2" aria-hidden>
                    {wave !== null ? `${formatFixed(wave)} m` : "—"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {/* Ingresso agli avvisi dove servono: sotto i propri spot. Apre la finestra account. */}
      {!empty && alerts && (
        <button
          type="button"
          onClick={alerts.onOpen}
          className="mt-1 flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-caption font-medium text-accent transition-colors hover:bg-card-2"
        >
          <BellIcon />
          {alerts.on ? t("topSpots.alertsOn") : t("topSpots.alertsCta")}
        </button>
      )}
    </section>
  );
}

function BellIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden>
      <path
        d="M10 3a4.5 4.5 0 0 0-4.5 4.5v2.6L4 13h12l-1.5-2.9V7.5A4.5 4.5 0 0 0 10 3zM8.2 15.5a1.9 1.9 0 0 0 3.6 0"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
