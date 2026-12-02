import type { RiskColor } from "@/lib/supabase/enums";
import { sunTimesForDay } from "@/lib/engine/sunTimes";
import { SURF_LEVELS, type ByLevel } from "@/lib/home/surfLevel";
import { ALERT_COLORS, ALERT_DAYS_AHEAD, ALERT_MIN_HOURS } from "./rules";

const HOUR_MS = 3_600_000;

/** Semafori di un'ora per i due livelli; null = ora mancante per quel livello (mai un colore inventato). */
export type LevelColors = ByLevel<RiskColor | null>;

export type AlertHour = {
  /** Inizio dell'ora, ms UTC (le righe di forecast_risk sono orarie). */
  timeMs: number;
  colors: LevelColors;
};

export type AlertColor = Extract<RiskColor, "verde" | "giallo">;

export type AlertWindow = {
  startMs: number;
  /** Fine esclusiva: ultima ora + 1 h. */
  endMs: number;
  /** Il migliore raggiunto nella finestra da uno dei due livelli. */
  color: AlertColor;
  /** Il migliore raggiunto da ciascun livello (per il testo: "Beginner ✓, Surfer !"). */
  best: LevelColors;
};

const RANK: Record<RiskColor, number> = { verde: 0, giallo: 1, rosso: 2 };

function better(a: RiskColor | null, b: RiskColor | null): RiskColor | null {
  if (a === null) return b;
  if (b === null) return a;
  return RANK[a] <= RANK[b] ? a : b;
}

/**
 * Ora di luce: il suo punto di mezzo cade tra alba e tramonto dello spot
 * (calcolo astronomico, sunTimes.ts). Così l'ora 7–8 con l'alba alle 7:40 non
 * conta, quella 16–17 col tramonto alle 16:50 sì.
 */
export function isDaylightHour(timeMs: number, lat: number, lng: number): boolean {
  const mid = timeMs + HOUR_MS / 2;
  const day = sunTimesForDay(lat, lng, new Date(timeMs).toISOString().slice(0, 10));
  return mid >= Date.parse(`${day.sunrise}:00Z`) && mid < Date.parse(`${day.sunset}:00Z`);
}

/** Inizio dell'ora in corso (ms UTC). */
export function hourStart(nowMs: number): number {
  return Math.floor(nowMs / HOUR_MS) * HOUR_MS;
}

/**
 * Finestre da segnalare per UNO spot (regole in rules.ts, decisioni
 * dell'autore del 02/12): ore di luce consecutive, dall'ora in corso ai
 * prossimi ALERT_DAYS_AHEAD giorni, in cui almeno uno dei due livelli ha un
 * colore di ALERT_COLORS, lunghe almeno ALERT_MIN_HOURS.
 *
 * Più semplice di findBestWindows (scheda spot): niente tolleranza né
 * margini, il colore è quello mostrato nell'app, così l'avviso dice ciò che
 * l'utente vedrà aprendola. Un'ora mancante, il buio o un'ora rossa per
 * entrambi i livelli interrompono la finestra.
 */
export function findAlertWindows(
  hours: readonly AlertHour[],
  spot: { lat: number; lng: number },
  nowMs: number,
): AlertWindow[] {
  const from = hourStart(nowMs);
  const to = from + ALERT_DAYS_AHEAD * 24 * HOUR_MS;
  const good = [...hours]
    .filter((h) => h.timeMs >= from && h.timeMs < to)
    .filter((h) => SURF_LEVELS.some((level) => isAlertColor(h.colors[level])))
    .filter((h) => isDaylightHour(h.timeMs, spot.lat, spot.lng))
    .sort((a, b) => a.timeMs - b.timeMs);

  const runs: AlertHour[][] = [];
  for (const h of good) {
    const run = runs[runs.length - 1];
    if (run && h.timeMs === run[run.length - 1].timeMs + HOUR_MS) run.push(h);
    else runs.push([h]);
  }

  return runs
    .filter((run) => run.length >= ALERT_MIN_HOURS)
    .map((run) => {
      const best = Object.fromEntries(
        SURF_LEVELS.map((level) => [level, run.reduce<RiskColor | null>((acc, h) => better(acc, h.colors[level]), null)]),
      ) as LevelColors;
      const overall = SURF_LEVELS.reduce<RiskColor | null>((acc, level) => better(acc, best[level]), null);
      return {
        startMs: run[0].timeMs,
        endMs: run[run.length - 1].timeMs + HOUR_MS,
        color: overall as AlertColor,
        best,
      };
    });
}

function isAlertColor(color: RiskColor | null): boolean {
  return color !== null && ALERT_COLORS.includes(color);
}
