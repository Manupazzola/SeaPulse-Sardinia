import { INPUT_LIMITS } from "@/lib/engine/inputValidity";
import type { PipelineMarine } from "@/lib/pipeline/openDataMarine";
import type { PipelineWeather, WeatherSource } from "@/lib/pipeline/openDataWeather";
import { OBSERVATION_STATIONS, obsKey } from "./stations";

/**
 * Errori di previsione contro osservazioni vere (S5 calibrazione automatica, 05/11/2026;
 * tabella forecast_errors, migrazione 0025). Funzioni pure, usate da scripts/forecast/verify.mts:
 *  1. stationForecast: la previsione di questo giro sui punti di osservazione (fino a 72 h);
 *  2. hourlyObservations: dalle osservazioni grezze (pipeline/observations.py) un valore per ora;
 *  3. forecastErrors: per ogni ora osservata, previsto − osservato per modello.
 * Mai un dato inventato: valore assente o fuori scala ⇒ null, riga senza errori ⇒ non scritta.
 */

const HOUR_MS = 3_600_000;
/** Anticipo massimo confrontato (ore dopo il giro). */
export const MAX_LEAD_H = 72;
/** Un'osservazione vale per l'ora intera se è a non più di questo dall'ora (METAR a :20 e :50). */
export const OBS_WINDOW_MIN = 15;
/** Per quanti giorni si tengono i file di previsione nello storage. */
export const KEEP_FORECAST_DAYS = 5;

export type WindModel = "combined" | WeatherSource;
export type WaveModel = "cmems" | "wam";
type Series = (number | null)[];

export type StationForecastFile = {
  /** Ora del giro (ISO, UTC). */
  issuedAt: string;
  runs: Record<string, string | null>;
  wamRun: string | null;
  /** Ore di validità (ISO, UTC): dopo issuedAt, al più MAX_LEAD_H ore dopo. */
  times: string[];
  stations: Record<
    string,
    { windKt?: Record<WindModel, Series>; windDirDeg?: Record<WindModel, Series>; waveM?: Record<WaveModel, Series> }
  >;
};

const iso = (ms: number) => new Date(ms).toISOString();
const parseUtc = (t: string) => Date.parse(t.endsWith("Z") ? t : `${t}:00Z`);

function sliceByTime(t0: string, series: Series | undefined, times: number[]): Series {
  const start = parseUtc(t0);
  return times.map((t) => {
    const v = series?.[Math.round((t - start) / HOUR_MS)];
    return v ?? null;
  });
}

/** Previsione del giro sui punti di osservazione, ore tra issuedAt (esclusa) e +MAX_LEAD_H. */
export function stationForecast(weather: PipelineWeather, marine: PipelineMarine, issuedAt: Date): StationForecastFile {
  const first = Math.floor(issuedAt.getTime() / HOUR_MS + 1) * HOUR_MS;
  const times: number[] = [];
  for (let t = first; t <= issuedAt.getTime() + MAX_LEAD_H * HOUR_MS; t += HOUR_MS) times.push(t);
  const stations: StationForecastFile["stations"] = {};
  for (const s of OBSERVATION_STATIONS) {
    const key = obsKey(s.code);
    if (s.kind === "wind") {
      const p = weather.points[key];
      if (!p) continue;
      const bm = p.windByModel;
      const pick = (field: "windKt" | "windDirDeg"): Record<WindModel, Series> => ({
        combined: sliceByTime(weather.t0, p[field], times),
        icon2i: sliceByTime(weather.t0, bm?.icon2i[field], times),
        iconeu: sliceByTime(weather.t0, bm?.iconeu[field], times),
        ecmwf: sliceByTime(weather.t0, bm?.ecmwf[field], times),
      });
      stations[s.code] = { windKt: pick("windKt"), windDirDeg: pick("windDirDeg") };
    } else {
      const p = marine.points[key];
      if (!p) continue;
      stations[s.code] = {
        waveM: { cmems: sliceByTime(marine.t0, p.waveHeightM, times), wam: sliceByTime(marine.t0, p.waveHeightWamM, times) },
      };
    }
  }
  return {
    issuedAt: issuedAt.toISOString(),
    runs: weather.runs,
    wamRun: marine.wam?.run ?? null,
    times: times.map(iso),
    stations,
  };
}

/** Osservazioni grezze da pipeline/observations.py. */
export type RawObservations = {
  wind: { station: string; time: string; windKt: number | null; windDirDeg: number | null }[];
  wave: { station: string; time: string; waveM: number | null }[];
};

export type HourlyObservation = { windKt?: number; windDirDeg?: number | null; waveM?: number };

const inRange = (v: number | null | undefined, [lo, hi]: readonly [number, number]): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

/**
 * Un valore per stazione e ora intera: l'osservazione più vicina all'ora entro OBS_WINDOW_MIN.
 * Valori fuori scala (INPUT_LIMITS) scartati. Direzione null = variabile o calma.
 */
export function hourlyObservations(raw: RawObservations): Map<string, Map<string, HourlyObservation>> {
  const best = new Map<string, { dist: number; obs: HourlyObservation }>();
  const consider = (station: string, time: string, obs: HourlyObservation) => {
    const t = Date.parse(time);
    if (!Number.isFinite(t)) return;
    const hour = Math.round(t / HOUR_MS) * HOUR_MS;
    const dist = Math.abs(t - hour);
    if (dist > OBS_WINDOW_MIN * 60_000) return;
    const key = `${station}|${iso(hour)}`;
    const prev = best.get(key);
    if (!prev || dist < prev.dist) best.set(key, { dist, obs });
  };
  for (const w of raw.wind) {
    if (!inRange(w.windKt, INPUT_LIMITS.windKt)) continue;
    const dir = inRange(w.windDirDeg, INPUT_LIMITS.directionDeg) && w.windKt > 0 ? w.windDirDeg % 360 : null;
    consider(w.station, w.time, { windKt: w.windKt, windDirDeg: dir });
  }
  for (const w of raw.wave) {
    if (!inRange(w.waveM, INPUT_LIMITS.waveHeightM)) continue;
    consider(w.station, w.time, { waveM: w.waveM });
  }
  const out = new Map<string, Map<string, HourlyObservation>>();
  for (const [key, { obs }] of best) {
    const [station, hour] = key.split("|");
    if (!out.has(station)) out.set(station, new Map());
    out.get(station)!.set(hour, obs);
  }
  return out;
}

/** Differenza più corta tra due direzioni, in [-180, 180): + = previsto in senso orario. */
export function directionError(forecastDeg: number, observedDeg: number): number {
  return ((((forecastDeg - observedDeg + 180) % 360) + 360) % 360) - 180;
}

export type ForecastErrorRow = {
  station_code: string;
  valid_time: string;
  issued_at: string;
  lead_h: number;
  obs_wind_kt: number | null;
  obs_wind_dir_deg: number | null;
  err_wind_kt: number | null;
  err_wind_icon2i_kt: number | null;
  err_wind_iconeu_kt: number | null;
  err_wind_ecmwf_kt: number | null;
  err_dir_deg: number | null;
  err_dir_icon2i_deg: number | null;
  err_dir_iconeu_deg: number | null;
  err_dir_ecmwf_deg: number | null;
  obs_wave_m: number | null;
  err_wave_cmems_m: number | null;
  err_wave_wam_m: number | null;
};

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
const diff = (f: number | null | undefined, o: number | null | undefined, d: number) =>
  typeof f === "number" && typeof o === "number" ? round(f - o, d) : null;
const dirDiff = (f: number | null | undefined, o: number | null | undefined) =>
  typeof f === "number" && typeof o === "number" ? Math.round(directionError(f, o)) : null;

const ERROR_FIELDS = [
  "err_wind_kt",
  "err_wind_icon2i_kt",
  "err_wind_iconeu_kt",
  "err_wind_ecmwf_kt",
  "err_dir_deg",
  "err_dir_icon2i_deg",
  "err_dir_iconeu_deg",
  "err_dir_ecmwf_deg",
  "err_wave_cmems_m",
  "err_wave_wam_m",
] as const;

/** Errori (previsto − osservato) di un file di previsione sulle ore già osservate. */
export function forecastErrors(
  file: StationForecastFile,
  observations: Map<string, Map<string, HourlyObservation>>,
): ForecastErrorRow[] {
  const issued = Date.parse(file.issuedAt);
  const rows: ForecastErrorRow[] = [];
  for (const [code, fc] of Object.entries(file.stations)) {
    const obsByHour = observations.get(code);
    if (!obsByHour) continue;
    file.times.forEach((time, i) => {
      const o = obsByHour.get(time);
      if (!o) return;
      const lead = Math.ceil((Date.parse(time) - issued) / HOUR_MS);
      if (lead < 1 || lead > MAX_LEAD_H) return;
      const wk = (m: WindModel) => fc.windKt?.[m]?.[i];
      const wd = (m: WindModel) => fc.windDirDeg?.[m]?.[i];
      const wv = (m: WaveModel) => fc.waveM?.[m]?.[i];
      const row: ForecastErrorRow = {
        station_code: code,
        valid_time: time,
        issued_at: file.issuedAt,
        lead_h: lead,
        obs_wind_kt: fc.windKt ? (o.windKt ?? null) : null,
        obs_wind_dir_deg: fc.windKt ? (o.windDirDeg ?? null) : null,
        err_wind_kt: diff(wk("combined"), o.windKt, 1),
        err_wind_icon2i_kt: diff(wk("icon2i"), o.windKt, 1),
        err_wind_iconeu_kt: diff(wk("iconeu"), o.windKt, 1),
        err_wind_ecmwf_kt: diff(wk("ecmwf"), o.windKt, 1),
        err_dir_deg: dirDiff(wd("combined"), o.windDirDeg),
        err_dir_icon2i_deg: dirDiff(wd("icon2i"), o.windDirDeg),
        err_dir_iconeu_deg: dirDiff(wd("iconeu"), o.windDirDeg),
        err_dir_ecmwf_deg: dirDiff(wd("ecmwf"), o.windDirDeg),
        obs_wave_m: fc.waveM ? (o.waveM ?? null) : null,
        err_wave_cmems_m: diff(wv("cmems"), o.waveM, 2),
        err_wave_wam_m: diff(wv("wam"), o.waveM, 2),
      };
      if (ERROR_FIELDS.some((f) => row[f] !== null)) rows.push(row);
    });
  }
  return rows;
}

/** Nome del file nello storage per un giro, e l'istante del giro dal nome. */
export const forecastFileName = (issuedAt: string) => `forecasts/${issuedAt.replace(/[:.]/g, "-")}.json`;
export function issuedAtFromFileName(name: string): number | null {
  const m = /(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z\.json$/.exec(name);
  return m ? Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z`) : null;
}
