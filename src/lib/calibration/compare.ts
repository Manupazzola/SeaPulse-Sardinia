/**
 * Calibrazione S2 — confronto previsto/reale, per spot e per modello (solo admin).
 * Legge le righe del diario (calibration_log: percepito dell'istruttore + fotografia del
 * modello scritta dal trigger, 0021–0023) e dice, spot per spot:
 *   - onda: quanto sbaglia l'onda effettiva allo spot e quale modello al largo
 *     (Copernicus o ECMWF WAM) ha il rapporto più STABILE con l'onda vista;
 *   - vento: quante volte ogni modello (ICON-2I, ICON-EU, ECMWF e il combinato) cade
 *     nella fascia vista, e di quanto sbaglia;
 *   - periodo: scarto tra periodo misurato col cronometro e periodo del modello;
 *   - semafori: uguale / modello più prudente / meno prudente, per livello.
 * Solo informativo: non cambia semafori né soglie. Dato assente ⇒ escluso, mai stimato.
 */
import type { Database } from "@/lib/supabase/database.types";
import type { RiskColor } from "@/lib/supabase/enums";
import { compareColors, type ColorComparison, type WindBand } from "./calibration";

type LogRow = Database["public"]["Tables"]["calibration_log"]["Row"];
export type CompareRow = Pick<
  LogRow,
  | "spot_id"
  | "wave_m"
  | "wave_over_max"
  | "period_s"
  | "wind_band"
  | "my_color_beginner"
  | "my_color_surfer"
  | "model_color_beginner"
  | "model_color_surfer"
  | "model_wave_m"
  | "model_wave_cmems_m"
  | "model_wave_wam_m"
  | "model_period_s"
  | "model_wind_kt"
  | "model_wind_icon2i_kt"
  | "model_wind_iconeu_kt"
  | "model_wind_ecmwf_kt"
>;

/**
 * Sotto questo numero di registrazioni non si nomina un "migliore": con 2–3 uscite il
 * vincitore è caso. Soglia statistica di presentazione, non di sicurezza.
 */
export const MIN_SAMPLES = 5;

/**
 * Rapporto onda vista / onda al largo solo se il modello dà almeno 0,1 m: sotto, il
 * rapporto esplode (0,25 m visti su 0,02 m = 12) e non dice niente.
 */
export const MIN_MODEL_WAVE_FOR_RATIO_M = 0.1;

export type WaveSource = "spot" | "cmems" | "wam";
export const WAVE_SOURCES: readonly WaveSource[] = ["spot", "cmems", "wam"];

export type WindModel = "combinato" | "icon2i" | "iconeu" | "ecmwf";
export const WIND_MODELS: readonly WindModel[] = ["combinato", "icon2i", "iconeu", "ecmwf"];
/** Solo i modelli grezzi concorrono al "migliore": il combinato è uno di loro. */
const RAW_WIND_MODELS: readonly WindModel[] = ["icon2i", "iconeu", "ecmwf"];

export type ErrorStats = {
  n: number;
  /** Media di (modello − visto): positivo = il modello sovrastima. */
  bias: number | null;
  /** Errore medio assoluto. */
  mae: number | null;
};

export type WaveStats = ErrorStats & {
  /** Righe con rapporto calcolabile (modello ≥ 0,1 m). */
  nRatio: number;
  /** Media di visto/modello: il "fattore" dello spot rispetto a quella fonte. */
  ratioMean: number | null;
  /** Dispersione del rapporto (dev. standard / media): più bassa = fonte più affidabile. */
  ratioCv: number | null;
};

export type WindStats = {
  n: number;
  /** Modello dentro la fascia vista. */
  inside: number;
  above: number;
  below: number;
  /** Media della distanza dalla fascia in nodi (0 se dentro; + sopra, − sotto). */
  bias: number | null;
};

export type ColorCounts = Record<ColorComparison, number>;

export type SpotComparison = {
  /** null = tutti gli spot insieme. */
  spotId: number | null;
  n: number;
  /** Righe "3+" escluse dalle statistiche d'onda (altezza vera sconosciuta). */
  waveOverMax: number;
  wave: Record<WaveSource, WaveStats>;
  /** Modello al largo col rapporto più stabile; null se pochi dati. */
  bestOffshore: Extract<WaveSource, "cmems" | "wam"> | null;
  wind: Record<WindModel, WindStats>;
  /** Modello grezzo che cade più spesso nella fascia vista; null se pochi dati o pari. */
  bestWind: WindModel | null;
  period: ErrorStats;
  colors: { beginner: ColorCounts; surfer: ColorCounts };
};

/** Limiti della fascia di vento in nodi (estremi inclusi; "25+" senza tetto). */
export function windBandRange(band: WindBand): { lo: number; hi: number } {
  if (band === "25+") return { lo: 25, hi: Infinity };
  const [lo, hi] = band.split("-").map(Number);
  return { lo, hi };
}

/** Distanza di un valore del modello da una fascia (estremi inclusi): 0 dentro, + sopra, − sotto. */
export function rangeOffset(model: number, range: { lo: number; hi: number }): number {
  if (model > range.hi) return model - range.hi;
  if (model < range.lo) return model - range.lo;
  return 0;
}

/** Distanza del vento del modello dalla fascia vista: 0 dentro, + sopra, − sotto. */
export function windOffset(modelKt: number, band: WindBand): number {
  return rangeOffset(modelKt, windBandRange(band));
}

export function mean(xs: readonly number[]): number | null {
  return xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length;
}

function errorStats(pairs: readonly { model: number; seen: number }[]): ErrorStats {
  return {
    n: pairs.length,
    bias: mean(pairs.map((p) => p.model - p.seen)),
    mae: mean(pairs.map((p) => Math.abs(p.model - p.seen))),
  };
}

function waveStats(pairs: readonly { model: number; seen: number }[]): WaveStats {
  const ratios = pairs.filter((p) => p.model >= MIN_MODEL_WAVE_FOR_RATIO_M).map((p) => p.seen / p.model);
  const m = mean(ratios);
  let cv: number | null = null;
  if (m !== null && m > 0 && ratios.length >= 2) {
    const variance = ratios.reduce((a, r) => a + (r - m) ** 2, 0) / (ratios.length - 1);
    cv = Math.sqrt(variance) / m;
  }
  return { ...errorStats(pairs), nRatio: ratios.length, ratioMean: m, ratioCv: cv };
}

const WAVE_FIELD: Record<WaveSource, keyof CompareRow> = {
  spot: "model_wave_m",
  cmems: "model_wave_cmems_m",
  wam: "model_wave_wam_m",
};
const WIND_FIELD: Record<WindModel, keyof CompareRow> = {
  combinato: "model_wind_kt",
  icon2i: "model_wind_icon2i_kt",
  iconeu: "model_wind_iconeu_kt",
  ecmwf: "model_wind_ecmwf_kt",
};

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function emptyColors(): ColorCounts {
  return { uguale: 0, modello_piu_prudente: 0, modello_meno_prudente: 0, manca_modello: 0 };
}

function summarize(spotId: number | null, rows: readonly CompareRow[]): SpotComparison {
  const waveRows = rows.filter((r) => !r.wave_over_max && r.wave_m !== null);

  const wave = Object.fromEntries(
    WAVE_SOURCES.map((src) => {
      const pairs = waveRows.flatMap((r) => {
        const model = num(r[WAVE_FIELD[src]]);
        return model === null ? [] : [{ model, seen: r.wave_m as number }];
      });
      return [src, waveStats(pairs)];
    }),
  ) as Record<WaveSource, WaveStats>;

  const wind = Object.fromEntries(
    WIND_MODELS.map((m) => {
      const offsets = rows.flatMap((r) => {
        const model = num(r[WIND_FIELD[m]]);
        return model === null || r.wind_band === null ? [] : [windOffset(model, r.wind_band as WindBand)];
      });
      const stats: WindStats = {
        n: offsets.length,
        inside: offsets.filter((o) => o === 0).length,
        above: offsets.filter((o) => o > 0).length,
        below: offsets.filter((o) => o < 0).length,
        bias: mean(offsets),
      };
      return [m, stats];
    }),
  ) as Record<WindModel, WindStats>;

  const period = errorStats(
    rows.flatMap((r) => {
      const model = num(r.model_period_s);
      const seen = num(r.period_s);
      return model === null || seen === null ? [] : [{ model, seen }];
    }),
  );

  const colors = { beginner: emptyColors(), surfer: emptyColors() };
  for (const r of rows) {
    colors.beginner[compareColors(r.my_color_beginner as RiskColor, r.model_color_beginner as RiskColor | null)]++;
    colors.surfer[compareColors(r.my_color_surfer as RiskColor, r.model_color_surfer as RiskColor | null)]++;
  }

  return {
    spotId,
    n: rows.length,
    waveOverMax: rows.filter((r) => r.wave_over_max).length,
    wave,
    bestOffshore: bestOffshore(wave),
    wind,
    bestWind: bestWind(wind),
    period,
    colors,
  };
}

/** Fonte al largo con dispersione del rapporto più bassa (servono MIN_SAMPLES rapporti). */
export function bestOffshore(wave: Record<WaveSource, WaveStats>): "cmems" | "wam" | null {
  const ok = (["cmems", "wam"] as const).filter((s) => wave[s].nRatio >= MIN_SAMPLES && wave[s].ratioCv !== null);
  if (ok.length === 0) return null;
  if (ok.length === 1) return ok[0];
  const [a, b] = ok.map((s) => wave[s].ratioCv as number);
  if (a === b) return null;
  return a < b ? "cmems" : "wam";
}

/**
 * Modello di vento grezzo dentro la fascia più spesso (in proporzione); a parità, chi
 * sbaglia meno in media. Null se nessuno ha MIN_SAMPLES righe o resta un pareggio.
 */
export function bestWind(wind: Record<WindModel, WindStats>): WindModel | null {
  const ok = RAW_WIND_MODELS.filter((m) => wind[m].n >= MIN_SAMPLES);
  if (ok.length === 0) return null;
  const score = (m: WindModel) => ({ hit: wind[m].inside / wind[m].n, err: Math.abs(wind[m].bias ?? 0) });
  const sorted = [...ok].sort((x, y) => {
    const a = score(x);
    const b = score(y);
    return b.hit - a.hit || a.err - b.err;
  });
  if (sorted.length > 1) {
    const a = score(sorted[0]);
    const b = score(sorted[1]);
    if (a.hit === b.hit && a.err === b.err) return null;
  }
  return sorted[0];
}

/** Riepilogo di tutti gli spot insieme (primo) e poi uno per spot, dal più registrato. */
export function compareBySpot(rows: readonly CompareRow[]): SpotComparison[] {
  if (rows.length === 0) return [];
  const bySpot = new Map<number, CompareRow[]>();
  for (const r of rows) {
    const list = bySpot.get(r.spot_id) ?? [];
    list.push(r);
    bySpot.set(r.spot_id, list);
  }
  const spots = [...bySpot.entries()]
    .map(([id, list]) => summarize(id, list))
    .sort((a, b) => b.n - a.n || (a.spotId as number) - (b.spotId as number));
  return [summarize(null, rows), ...spots];
}
