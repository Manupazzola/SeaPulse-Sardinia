"use client";

import type { ReactNode } from "react";
import type { HomeSpot } from "@/lib/home/useHomeData";
import type { Ranking, SpotOutlook } from "@/lib/engine/topSpots";
import { RiskDot } from "@/components/ui/RiskDot";
import { formatFixed, t } from "@/lib/i18n/t";
import { formatClock } from "@/lib/home/hourOffset";
import { formatDayWord, outlookLines } from "@/lib/home/topSpotText";
import { SURF_LEVELS, surfLevelLabel, type SurfLevel } from "@/lib/home/surfLevel";

/** Filtri sul tempo di guida; null = tutta l'isola. */
export const DRIVE_LIMITS = [30, 60, 120, null] as const;
export type DriveLimit = (typeof DRIVE_LIMITS)[number];
/** Un'ora: abbastanza per avere scelta quasi ovunque, ancora una distanza "da oggi pomeriggio". */
export const DEFAULT_DRIVE_LIMIT: DriveLimit = 60;

const LIMIT_LABEL = { 30: "topSpots.drive.30", 60: "topSpots.drive.60", 120: "topSpots.drive.120" } as const;

/** Da dove viene (o perché manca) il tempo di guida. */
export type PositionMode = "strada" | "stima" | "senza" | "fuori" | "traghetto";

export type TopSpotsPanelProps = {
  spotById: ReadonlyMap<number, HomeSpot>;
  ranking: Ranking;
  /** null = ospite: niente sezione "I tuoi spot". */
  favorites: SpotOutlook[] | null;
  level: SurfLevel;
  onLevel: (level: SurfLevel) => void;
  limit: DriveLimit;
  onLimit: (limit: DriveLimit) => void;
  position: PositionMode;
  /** Ora di una posizione non più fresca, se l'aggiornamento non è riuscito. */
  oldPositionMs: number | null;
  departMs: number;
  /** Si parte adesso (slider fermo) o all'ora dello slider. */
  leavingNow: boolean;
  nowMs: number;
  onSelect: (spot: HomeSpot) => void;
  alerts?: { on: boolean; onOpen: () => void };
};

const POSITION_NOTE = {
  strada: "topSpots.noTraffic",
  stima: "topSpots.driveUnavailable",
  senza: "topSpots.noPosition",
  fuori: "topSpots.outside",
  traghetto: "topSpots.ferry",
} as const;

/**
 * Contenuto del pannello "Spot migliori" (solo disegno: dati e scelte arrivano dal genitore).
 * Livello, filtro di guida, i propri spot, la classifica. I due semafori ci sono sempre.
 */
export function TopSpotsPanel(props: TopSpotsPanelProps) {
  const { ranking, favorites, level, position, departMs, nowMs, spotById, alerts } = props;
  const located = position === "strada" || position === "stima";
  const dawn = ranking.mode === "alba";
  const when = `${formatDayWord(departMs, nowMs)} ${formatClock(departMs)}`;
  const row = (outlook: SpotOutlook, rank?: number) => {
    const spot = spotById.get(outlook.spotId);
    return spot ? (
      <OutlookRow
        key={spot.id}
        spot={spot}
        outlook={outlook}
        rank={rank}
        level={level}
        lines={outlookLines(outlook, { level, located, dawn, nowMs })}
        onSelect={props.onSelect}
      />
    ) : null;
  };

  return (
    <>
      <p className="text-title font-semibold text-ink">
        {dawn
          ? t("topSpots.dawnTitle", { day: formatDayWord(ranking.sunriseMs ?? departMs, nowMs) })
          : located
            ? props.leavingNow
              ? t("topSpots.leavingNow", { time: formatClock(departMs) })
              : t("topSpots.leavingAt", { time: when })
            : t("topSpots.atHour", { time: when })}
      </p>
      {(dawn || located) && (
        <p className="mt-0.5 text-caption leading-snug text-ink-2">
          {dawn ? `${t("topSpots.dawnBody")} ${t("topSpots.dawnNote")}` : t("topSpots.arrivalNote")}
        </p>
      )}

      <Choices label={t("topSpots.level")} hideLabel>
        {SURF_LEVELS.map((l) => (
          <Choice key={l} pressed={l === level} onClick={() => props.onLevel(l)}>
            {surfLevelLabel(l)}
          </Choice>
        ))}
      </Choices>
      {located && (
        <Choices label={t("topSpots.drive")}>
          {DRIVE_LIMITS.map((m) => (
            <Choice key={m ?? "all"} pressed={m === props.limit} onClick={() => props.onLimit(m)}>
              {t(m === null ? "topSpots.drive.all" : LIMIT_LABEL[m])}
            </Choice>
          ))}
        </Choices>
      )}

      {favorites && (
        <section className="mt-4">
          <h3 className="type-overline font-medium text-ink-3">{t("topSpots.favorites")}</h3>
          {favorites.length === 0 ? (
            <p className="py-2 text-caption leading-snug text-ink-2">{t("topSpots.favoritesEmpty")}</p>
          ) : (
            <ul className="divide-y divide-line">{favorites.map((o) => row(o))}</ul>
          )}
          {favorites.length > 0 && alerts && (
            <button
              type="button"
              onClick={alerts.onOpen}
              className="flex min-h-11 w-full items-center gap-1.5 text-left text-small font-medium text-accent"
            >
              <BellIcon />
              {alerts.on ? t("topSpots.alertsOn") : t("topSpots.alertsCta")}
            </button>
          )}
        </section>
      )}

      <section className={favorites ? "mt-2 border-t border-line pt-4" : "mt-4"}>
        <h3 className="type-overline font-medium text-ink-3">
          {t(located ? "topSpots.ranking.near" : "topSpots.ranking.island")}
        </h3>
        {ranking.top.length > 0 ? (
          <ol className="divide-y divide-line">{ranking.top.map((o, i) => row(o, i + 1))}</ol>
        ) : (
          <div className="py-3 text-small leading-snug text-ink-2">
            <p>
              {t(ranking.moreFarther ? "topSpots.noneNear" : dawn ? "topSpots.noneDawn" : "topSpots.none", {
                level: surfLevelLabel(level),
              })}
            </p>
            {ranking.moreFarther && (
              <button
                type="button"
                onClick={() => props.onLimit(null)}
                className="min-h-11 text-small font-semibold text-accent"
              >
                {t("topSpots.widen")}
              </button>
            )}
          </div>
        )}
      </section>

      <p className="mt-2 border-t border-line pt-2.5 text-caption leading-snug text-ink-3">
        {t(POSITION_NOTE[position])}
        {props.oldPositionMs !== null && ` ${t("topSpots.oldPosition", { time: formatClock(props.oldPositionMs) })}`}
      </p>
    </>
  );
}

/** `hideLabel`: Beginner / Surfer si spiega da solo, l'etichetta resta per il lettore di schermo. */
function Choices({ label, hideLabel = false, children }: { label: string; hideLabel?: boolean; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="mt-3">
      {!hideLabel && <p className="mb-1 text-label font-medium text-ink-3">{label}</p>}
      <div className="flex rounded-xl bg-card p-0.5">{children}</div>
    </div>
  );
}

function Choice({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`min-h-10 flex-auto rounded-[10px] px-2 text-small font-medium whitespace-nowrap transition-colors ${
        pressed ? "bg-accent text-on-accent" : "text-ink-2 hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function OutlookRow({
  spot,
  outlook,
  rank,
  level,
  lines,
  onSelect,
}: {
  spot: HomeSpot;
  outlook: SpotOutlook;
  rank?: number;
  level: SurfLevel;
  lines: string[][];
  onSelect: (spot: HomeSpot) => void;
}) {
  const wave = outlook.hour?.waveHeightM ?? null;
  return (
    <li>
      <button type="button" onClick={() => onSelect(spot)} className="flex w-full gap-2.5 py-3 text-left">
        {rank !== undefined && <span className="tabular w-3 shrink-0 text-body font-semibold text-ink-3">{rank}</span>}
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 text-body font-semibold break-words text-ink">{spot.name}</span>
            <span className="tabular shrink-0 text-small font-medium text-ink">
              {wave === null ? t("topSpots.waveMissing") : t("topSpots.wave", { height: formatFixed(wave) })}
            </span>
          </span>
          <span className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
            {SURF_LEVELS.map((l) => {
              const color = outlook.hour?.colors[l] ?? null;
              const word = color ? t(`risk.${color}`).toLowerCase() : t("common.noData");
              return (
                <span
                  key={l}
                  className={`flex items-center gap-1.5 text-caption ${l === level ? "font-semibold text-ink" : "text-ink-2"}`}
                >
                  {color ? <RiskDot color={color} size="sm" /> : <span aria-hidden>—</span>}
                  {t("topSpots.levelColor", { level: surfLevelLabel(l), color: word })}
                </span>
              );
            })}
          </span>
          {lines.map((parts, i) => (
            // il puntino sta davanti a ogni pezzo: a inizio riga finisce nel margine tagliato, mai appeso a fine riga
            <span key={i} className={`block overflow-hidden text-caption leading-relaxed text-ink-2 ${i === 0 ? "mt-1.5" : ""}`}>
              <span className="tabular -ml-3 flex flex-wrap">
                {parts.map((part) => (
                  <span key={part} className="flex before:w-3 before:shrink-0 before:text-center before:content-['·']">
                    {part}
                  </span>
                ))}
              </span>
            </span>
          ))}
        </span>
      </button>
    </li>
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
