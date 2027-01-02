"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { HomeSpot } from "@/lib/home/useHomeData";
import { currentHourStart, hourOffsetToDate } from "@/lib/home/hourOffset";
import { useDriveTable, useSpotHours, type SpotHoursState } from "@/lib/home/useTopSpots";
import { driveTo, isInSardinia, type DriveTable } from "@/lib/home/driveTimes";
import type { UserFix } from "@/lib/home/useUserLocation";
import {
  dawnOutlook,
  outlookFrom,
  rankTopSpots,
  visibleSpots,
  type HourRisk,
  type SpotOutlook,
} from "@/lib/engine/topSpots";
import { rankFavorites, type LevelColors } from "@/lib/home/favorites";
import type { SurfLevel } from "@/lib/home/surfLevel";
import { LoadError } from "@/components/ui/Notice";
import { t } from "@/lib/i18n/t";
import { DEFAULT_DRIVE_LIMIT, TopSpotsPanel, type DriveLimit, type PositionMode } from "./TopSpotsPanel";

const MINUTE = 60_000;
/** Oltre, una posizione che non si è riusciti ad aggiornare va dichiarata con la sua ora. */
const OLD_POSITION_MS = 10 * MINUTE;

type Props = {
  spots: HomeSpot[] | null;
  hourOffset: number;
  onSelectSpot: (spot: HomeSpot) => void;
  /** Spot preferiti; null = ospite (niente sezione "I tuoi spot"). */
  favoriteIds: ReadonlySet<number> | null;
  /** Ultima posizione nota, solo in memoria; null = non data. */
  position: UserFix | null;
  /** Rilegge la posizione col permesso già dato (senza permesso non fa niente). */
  onRefreshPosition: () => void;
  /** Avvisi sui preferiti: già attivi su questo dispositivo, e come aprire le impostazioni (finestra account). */
  alerts?: { on: boolean; onOpen: () => void };
};

/**
 * "Spot migliori": bottone in alto sulla mappa, al tocco il pannello che risponde a "vale la pena
 * partire adesso, da qui?" (regole in `lib/engine/topSpots.ts`). Si parte adesso, o all'ora
 * dello slider se è stato spostato. Senza posizione resta la classifica dell'isola.
 */
export function TopSpotsPill({ spots, hourOffset, onSelectSpot, favoriteIds, position, onRefreshPosition, alerts }: Props) {
  // null = chiuso; altrimenti l'ora attuale, aggiornata ogni minuto a pannello aperto
  const [nowMs, setNowMs] = useState<number | null>(null);
  // Si apre su Surfer (scelta dell'autore, 02/01/2027); ogni riga mostra comunque entrambi i semafori.
  const [level, setLevel] = useState<SurfLevel>("praticante");
  const [limit, setLimit] = useState<DriveLimit>(DEFAULT_DRIVE_LIMIT);
  const rootRef = useRef<HTMLDivElement>(null);
  const open = nowMs !== null;

  // tap fuori o Esc: si chiude, come gli altri menu dell'app
  useEffect(() => {
    if (!open) return;
    const close = () => setNowMs(null);
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const timer = setInterval(() => setNowMs(Date.now()), MINUTE);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      clearInterval(timer);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = () => {
    if (open) return setNowMs(null);
    setNowMs(Date.now());
    onRefreshPosition();
  };

  const startMs =
    nowMs === null
      ? null
      : hourOffset === 0
        ? currentHourStart(new Date(nowMs)).getTime()
        : hourOffsetToDate(hourOffset, new Date(nowMs)).getTime();
  const hours = useSpotHours(startMs);
  const drive = useDriveTable(open && position !== null);

  return (
    <div ref={rootRef} className="flex flex-col items-center">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex h-11 items-center gap-2 rounded-full border border-line-strong bg-panel px-3 text-body font-semibold whitespace-nowrap text-ink shadow-[var(--sp-shadow-float)] transition-colors hover:bg-card-2 min-[360px]:px-4"
      >
        <CompassIcon />
        {t("topSpots.title")}
      </button>

      {nowMs !== null && startMs !== null && (
        <div className="mt-2 max-h-[calc(100dvh-10rem)] w-[min(94vw,400px)] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-panel p-4 shadow-[0_12px_40px_rgb(0_0_0/0.45)]">
          <PanelBody
            spots={spots ?? []}
            hours={hours}
            table={drive.table}
            tableLoading={position !== null && drive.status === "carico"}
            position={position}
            favoriteIds={favoriteIds}
            level={level}
            onLevel={setLevel}
            limit={limit}
            onLimit={setLimit}
            nowMs={nowMs}
            departMs={hourOffset === 0 ? nowMs : startMs}
            leavingNow={hourOffset === 0}
            onSelect={(spot) => {
              setNowMs(null);
              onSelectSpot(spot);
            }}
            alerts={
              alerts && {
                on: alerts.on,
                onOpen: () => {
                  setNowMs(null);
                  alerts.onOpen();
                },
              }
            }
          />
        </div>
      )}
    </div>
  );
}

type BodyProps = {
  spots: HomeSpot[];
  hours: SpotHoursState;
  table: DriveTable | null;
  tableLoading: boolean;
  position: UserFix | null;
  favoriteIds: ReadonlySet<number> | null;
  level: SurfLevel;
  onLevel: (level: SurfLevel) => void;
  limit: DriveLimit;
  onLimit: (limit: DriveLimit) => void;
  nowMs: number;
  departMs: number;
  leavingNow: boolean;
  onSelect: (spot: HomeSpot) => void;
  alerts?: { on: boolean; onOpen: () => void };
};

const NO_HOURS = new Map<number, HourRisk>();

/** Mette insieme previsioni, posizione e tabella di guida; poi disegna `TopSpotsPanel`. */
export function PanelBody({ spots, hours, table, tableLoading, position, favoriteIds, ...rest }: BodyProps) {
  const { level, limit, departMs } = rest;
  const { bySpot } = hours;

  const view = useMemo(() => {
    if (!bySpot || tableLoading) return null;
    const shown = visibleSpots(spots);
    const byId = new Map(shown.map((s) => [s.id, s]));
    let mode: PositionMode = "senza";
    let drives: Map<number, ReturnType<typeof driveTo>> | null = null;
    if (position && !isInSardinia(position)) mode = "fuori";
    else if (position) {
      drives = new Map(shown.map((s) => [s.id, driveTo(table, position, s)]));
      mode = table ? "strada" : "stima";
      if (shown.length > 0 && [...drives.values()].every((d) => d === null)) {
        mode = "traghetto";
        drives = null;
      }
    }
    const driveOf = drives && ((s: { id: number }) => drives.get(s.id) ?? null);
    const ranking = rankTopSpots(shown, bySpot, { level, departMs, driveOf, maxDriveMinutes: driveOf ? limit : null });

    let favorites: SpotOutlook[] | null = null;
    if (favoriteIds) {
      const outlook = ranking.mode === "alba" ? dawnOutlook : outlookFrom;
      const byFavorite = new Map(
        shown
          .filter((s) => favoriteIds.has(s.id))
          .map((s) => [s.id, outlook(s, bySpot.get(s.id) ?? NO_HOURS, level, departMs, driveOf ? driveOf(s) : null)]),
      );
      const colors = new Map<number, Partial<LevelColors>>(
        [...byFavorite].map(([id, o]) => [id, o.hour?.colors ?? {}]),
      );
      favorites = rankFavorites(favoriteIds, shown, colors).map((r) => byFavorite.get(r.spot.id)!);
    }
    return { byId, mode, ranking, favorites };
  }, [bySpot, tableLoading, spots, position, table, level, limit, departMs, favoriteIds]);

  if (hours.error) return <LoadError className="py-2" title={t("topSpots.error")} detail={hours.error} />;
  if (!view) return <p className="py-2 text-small text-ink-2">{t("topSpots.loading")}</p>;
  const located = view.mode === "strada" || view.mode === "stima";
  return (
    <TopSpotsPanel
      {...rest}
      spotById={view.byId}
      ranking={view.ranking}
      favorites={view.favorites}
      position={view.mode}
      oldPositionMs={located && position && rest.nowMs - position.atMs > OLD_POSITION_MS ? position.atMs : null}
    />
  );
}

/** Ago di bussola: indica una direzione, come l'etichetta. Stesso tratto delle altre icone della mappa. */
function CompassIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden className="text-accent">
      <circle cx="9" cy="9" r="7" stroke="currentColor" strokeWidth="1.5" />
      <path d="M12.1 5.9 10.4 10.4 5.9 12.1 7.6 7.6Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}
