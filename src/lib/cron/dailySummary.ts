import { sunTimesForDay } from "@/lib/engine/sunTimes";
import { APP_TIME_ZONE } from "@/lib/home/hourOffset";

/**
 * Riepilogo giornaliero per spot e pulizia delle righe orarie vecchie
 * (tabella spot_daily_summary, migrazione 0019; lo usa scripts/forecast/prune.mts).
 * Decisioni dell'autore (23/10/2026): si tengono 2 giorni interi prima di oggi (ora
 * italiana); per ogni giorno più vecchio, nelle ore di luce, le ore verdi/gialle/rosse/
 * mancanti per Beginner e Surfer più onda e vento medi; poi le righe orarie si cancellano.
 */

/** Giorni interi (ora italiana) tenuti nelle tabelle orarie prima di oggi. */
export const KEEP_PAST_DAYS = 2;

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

const dayKeyInZone = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: APP_TIME_ZONE });
const hourInZone = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: APP_TIME_ZONE });

/** Giorno di calendario in ora italiana, "YYYY-MM-DD". */
export function italianDay(ms: number): string {
  return dayKeyInZone.format(new Date(ms));
}

/**
 * Mezzanotte italiana del giorno "YYYY-MM-DD", in ms UTC. L'ora legale cambia alle
 * 01:00 UTC: alle 00:00 UTC vale ancora lo scarto della sera prima, cioè quello della mezzanotte.
 */
export function italianMidnight(day: string): number {
  const utcMidnight = Date.parse(`${day}T00:00:00Z`);
  const offsetHours = Number(hourInZone.format(new Date(utcMidnight)));
  return utcMidnight - offsetHours * HOUR_MS;
}

/** Le righe con forecast_time prima di questo istante vanno riassunte e cancellate. */
export function pruneCutoff(now: Date = new Date()): Date {
  const today = italianMidnight(italianDay(now.getTime()));
  // a mezzogiorno UTC per non cadere sul giorno sbagliato nei giorni di 23/25 ore
  return new Date(italianMidnight(italianDay(today - KEEP_PAST_DAYS * DAY_MS + 12 * HOUR_MS)));
}

export type SummarySpot = { id: number; lat: number; lng: number; grid_cell_id: number | null };
export type SummaryRiskRow = {
  spot_id: number;
  level_code: string;
  forecast_time: string;
  color: "verde" | "giallo" | "rosso";
  is_missing: boolean;
};
export type SummaryDerivedRow = {
  spot_id: number;
  forecast_time: string;
  swell_effective_height_m: number | null;
  is_missing: boolean;
};
export type SummaryWindRow = {
  grid_cell_id: number;
  forecast_time: string;
  wind_speed_10m_kt: number | null;
  is_missing: boolean;
};

export type DailySummaryRow = {
  spot_id: number;
  day: string;
  daylight_hours: number;
  beginner_green: number;
  beginner_yellow: number;
  beginner_red: number;
  beginner_missing: number;
  surfer_green: number;
  surfer_yellow: number;
  surfer_red: number;
  surfer_missing: number;
  wave_mean_m: number | null;
  wind_mean_kt: number | null;
};

const LEVELS = { principiante: "beginner", praticante: "surfer" } as const;

function key(id: number, ms: number): string {
  return `${id}|${ms}`;
}

/** Ore (inizio, ms UTC) del giorno italiano con il centro dell'ora tra alba e tramonto allo spot. */
export function daylightHours(spot: SummarySpot, day: string): number[] {
  const start = italianMidnight(day);
  const end = italianMidnight(italianDay(start + 36 * HOUR_MS));
  const out: number[] = [];
  for (let t = start; t < end; t += HOUR_MS) {
    const centre = t + HOUR_MS / 2;
    const sun = sunTimesForDay(spot.lat, spot.lng, new Date(centre).toISOString().slice(0, 10));
    if (centre >= Date.parse(`${sun.sunrise}Z`) && centre < Date.parse(`${sun.sunset}Z`)) out.push(t);
  }
  return out;
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100;
}

/**
 * Un riepilogo per ogni spot e giorno italiano presente nelle righe di rischio o derivati.
 * Le righe di rischio devono essere già filtrate su surf e spot (non zone kayak).
 */
export function summarizeDays(
  spots: SummarySpot[],
  risk: SummaryRiskRow[],
  derived: SummaryDerivedRow[],
  wind: SummaryWindRow[],
): DailySummaryRow[] {
  const riskBy = new Map<string, SummaryRiskRow>();
  for (const r of risk) riskBy.set(`${r.level_code}|${key(r.spot_id, Date.parse(r.forecast_time))}`, r);
  const derivedBy = new Map(derived.map((d) => [key(d.spot_id, Date.parse(d.forecast_time)), d]));
  const windBy = new Map(wind.map((w) => [key(w.grid_cell_id, Date.parse(w.forecast_time)), w]));

  const days = new Map<number, Set<string>>();
  for (const r of [...risk, ...derived]) {
    const set = days.get(r.spot_id) ?? new Set<string>();
    set.add(italianDay(Date.parse(r.forecast_time)));
    days.set(r.spot_id, set);
  }

  const out: DailySummaryRow[] = [];
  for (const spot of spots) {
    for (const day of [...(days.get(spot.id) ?? [])].sort()) {
      const hours = daylightHours(spot, day);
      const row: DailySummaryRow = {
        spot_id: spot.id,
        day,
        daylight_hours: hours.length,
        beginner_green: 0,
        beginner_yellow: 0,
        beginner_red: 0,
        beginner_missing: 0,
        surfer_green: 0,
        surfer_yellow: 0,
        surfer_red: 0,
        surfer_missing: 0,
        wave_mean_m: null,
        wind_mean_kt: null,
      };
      const waves: number[] = [];
      const winds: number[] = [];
      for (const t of hours) {
        for (const [code, name] of Object.entries(LEVELS)) {
          const r = riskBy.get(`${code}|${key(spot.id, t)}`);
          if (!r || r.is_missing) row[`${name}_missing`]++;
          else if (r.color === "verde") row[`${name}_green`]++;
          else if (r.color === "giallo") row[`${name}_yellow`]++;
          else row[`${name}_red`]++;
        }
        const d = derivedBy.get(key(spot.id, t));
        if (d && !d.is_missing && d.swell_effective_height_m !== null) waves.push(d.swell_effective_height_m);
        const w = spot.grid_cell_id === null ? undefined : windBy.get(key(spot.grid_cell_id, t));
        if (w && !w.is_missing && w.wind_speed_10m_kt !== null) winds.push(w.wind_speed_10m_kt);
      }
      row.wave_mean_m = mean(waves);
      row.wind_mean_kt = mean(winds);
      out.push(row);
    }
  }
  return out;
}
