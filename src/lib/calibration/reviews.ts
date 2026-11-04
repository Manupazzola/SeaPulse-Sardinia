/**
 * Calibrazione S3 — le recensioni "✓ sul posto" come seconda fonte di confronto
 * (solo admin). Le righe arrivano da calibration_reviews() (migrazione 0024): solo
 * sessioni verificate, chiuse, di almeno 15 minuti e non nascoste dalle segnalazioni;
 * la fotografia del modello l'ha scritta il trigger all'ora d'ingresso in acqua.
 *
 * Tenuta SEPARATA dal diario dell'istruttore: chi recensisce non è istruttore, stima
 * l'onda a fasce larghe e non dà un colore. Quindi:
 *   - onda e vento: quante volte il modello cade nella fascia detta, sopra o sotto;
 *   - "per te com'era?": tabella incrociata con il semaforo del modello, senza
 *     tradurla in un colore (quella regola, se servirà, la decide l'autore).
 * Solo informativo: non cambia semafori né soglie. Dato assente ⇒ escluso.
 */
import type { Database } from "@/lib/supabase/database.types";
import type { RiskColor } from "@/lib/supabase/enums";
import type { WindBand } from "./calibration";
import { MIN_SAMPLES, mean, rangeOffset, windBandRange, WIND_MODELS, type WindModel } from "./compare";
import { isReviewWaveBand, type ReviewFeeling, type ReviewWaveBand } from "@/lib/home/reviewScales";

export type ReviewRow = Database["public"]["Functions"]["calibration_reviews"]["Returns"][number];

/**
 * Fascia d'onda in metri per il confronto. "Piatto" = fino a 0,25 m: scelta di
 * presentazione di Claude (04/11), non di sicurezza, modificabile.
 */
export const FLAT_MAX_M = 0.25;
export function reviewWaveRange(band: ReviewWaveBand): { lo: number; hi: number } {
  switch (band) {
    case "piatto":
      return { lo: 0, hi: FLAT_MAX_M };
    case "0-0.5":
      return { lo: 0, hi: 0.5 };
    case "2+":
      return { lo: 2, hi: Infinity };
    default: {
      const [lo, hi] = band.split("-").map(Number);
      return { lo, hi };
    }
  }
}

export type BandStats = {
  n: number;
  inside: number;
  above: number;
  below: number;
  /** Media della distanza dalla fascia (0 se dentro; + il modello dice di più). */
  bias: number | null;
};

export type ReviewWaveSource = "spot" | "cmems" | "wam";
export const REVIEW_WAVE_SOURCES: readonly ReviewWaveSource[] = ["spot", "cmems", "wam"];

export const FEELINGS: readonly ReviewFeeling[] = ["facile", "giusta", "impegnativa", "troppo"];
export type ColorOrMissing = RiskColor | "manca";
export const COLOR_COLUMNS: readonly ColorOrMissing[] = ["verde", "giallo", "rosso", "manca"];
export type FeelingTable = Record<ReviewFeeling, Record<ColorOrMissing, number>>;

export type ReviewSpotComparison = {
  /** null = tutti gli spot insieme. */
  spotId: number | null;
  n: number;
  wave: Record<ReviewWaveSource, BandStats>;
  wind: Record<WindModel, BandStats>;
  /** Modello di vento grezzo che cade più spesso nella fascia; null se pochi dati o pari. */
  bestWind: WindModel | null;
  feeling: { beginner: FeelingTable; surfer: FeelingTable };
};

const WAVE_FIELD: Record<ReviewWaveSource, keyof ReviewRow> = {
  spot: "model_wave_m",
  cmems: "model_wave_cmems_m",
  wam: "model_wave_wam_m",
};
const WIND_FIELD: Record<WindModel, keyof ReviewRow> = {
  combinato: "model_wind_kt",
  icon2i: "model_wind_icon2i_kt",
  iconeu: "model_wind_iconeu_kt",
  ecmwf: "model_wind_ecmwf_kt",
};
const WIND_BAND_CODES: readonly string[] = ["0-5", "5-10", "10-15", "15-20", "20-25", "25+"];

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function bandStats(offsets: readonly number[]): BandStats {
  return {
    n: offsets.length,
    inside: offsets.filter((o) => o === 0).length,
    above: offsets.filter((o) => o > 0).length,
    below: offsets.filter((o) => o < 0).length,
    bias: mean(offsets),
  };
}

function emptyFeelingTable(): FeelingTable {
  const row = () => ({ verde: 0, giallo: 0, rosso: 0, manca: 0 });
  return { facile: row(), giusta: row(), impegnativa: row(), troppo: row() };
}

function isFeeling(v: unknown): v is ReviewFeeling {
  return FEELINGS.includes(v as ReviewFeeling);
}

/** Più spesso nella fascia (in proporzione), a parità chi sbaglia meno; servono MIN_SAMPLES. */
function bestWindOf(wind: Record<WindModel, BandStats>): WindModel | null {
  const ok = (["icon2i", "iconeu", "ecmwf"] as const).filter((m) => wind[m].n >= MIN_SAMPLES);
  if (ok.length === 0) return null;
  const score = (m: WindModel) => ({ hit: wind[m].inside / wind[m].n, err: Math.abs(wind[m].bias ?? 0) });
  const sorted = [...ok].sort((x, y) => score(y).hit - score(x).hit || score(x).err - score(y).err);
  if (sorted.length > 1) {
    const a = score(sorted[0]);
    const b = score(sorted[1]);
    if (a.hit === b.hit && a.err === b.err) return null;
  }
  return sorted[0];
}

function summarize(spotId: number | null, rows: readonly ReviewRow[]): ReviewSpotComparison {
  const wave = Object.fromEntries(
    REVIEW_WAVE_SOURCES.map((src) => {
      const offsets = rows.flatMap((r) => {
        const model = num(r[WAVE_FIELD[src]]);
        if (model === null || !isReviewWaveBand(r.review_wave_band)) return [];
        return [rangeOffset(model, reviewWaveRange(r.review_wave_band))];
      });
      return [src, bandStats(offsets)];
    }),
  ) as Record<ReviewWaveSource, BandStats>;

  const wind = Object.fromEntries(
    WIND_MODELS.map((m) => {
      const offsets = rows.flatMap((r) => {
        const model = num(r[WIND_FIELD[m]]);
        if (model === null || !WIND_BAND_CODES.includes(r.review_wind_band ?? "")) return [];
        return [rangeOffset(model, windBandRange(r.review_wind_band as WindBand))];
      });
      return [m, bandStats(offsets)];
    }),
  ) as Record<WindModel, BandStats>;

  const feeling = { beginner: emptyFeelingTable(), surfer: emptyFeelingTable() };
  for (const r of rows) {
    if (!isFeeling(r.review_feeling)) continue;
    feeling.beginner[r.review_feeling][r.model_color_beginner ?? "manca"]++;
    feeling.surfer[r.review_feeling][r.model_color_surfer ?? "manca"]++;
  }

  return { spotId, n: rows.length, wave, wind, bestWind: bestWindOf(wind), feeling };
}

/** Tutti gli spot insieme (primo) e poi uno per spot, dal più recensito. */
export function compareReviewsBySpot(rows: readonly ReviewRow[]): ReviewSpotComparison[] {
  if (rows.length === 0) return [];
  const bySpot = new Map<number, ReviewRow[]>();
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
