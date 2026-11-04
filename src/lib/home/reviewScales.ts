/**
 * Scelte rapide della recensione a fine sessione (Calibrazione S3, 04/11/2026).
 * Tenerle allineate ai CHECK di supabase/migrations/0024_review_calibration.sql.
 * Onda a fasce larghe (decisione dell'autore: chi non è istruttore stima male
 * l'altezza); vento e mare con le stesse scale del diario di calibrazione.
 */
import { SEA_QUALITY, WIND_BANDS, type SeaQuality, type WindBand } from "@/lib/calibration/calibration";

export type ReviewWaveBand = "piatto" | "0-0.5" | "0.5-1" | "1-1.5" | "1.5-2" | "2+";
export const REVIEW_WAVE_BANDS: readonly { code: ReviewWaveBand; label: string }[] = [
  { code: "piatto", label: "Piatto" },
  { code: "0-0.5", label: "Fino a 0,5 m" },
  { code: "0.5-1", label: "0,5–1 m" },
  { code: "1-1.5", label: "1–1,5 m" },
  { code: "1.5-2", label: "1,5–2 m" },
  { code: "2+", label: "Oltre 2 m" },
];

export const REVIEW_WIND_BANDS: readonly { code: WindBand; label: string }[] = WIND_BANDS.map((code) => ({
  code,
  label: code === "25+" ? "25+ nodi" : `${code.replace("-", "–")} nodi`,
}));

export const REVIEW_SEA_QUALITY: readonly { code: SeaQuality; label: string }[] = SEA_QUALITY;

export type ReviewFeeling = "facile" | "giusta" | "impegnativa" | "troppo";
export const REVIEW_FEELINGS: readonly { code: ReviewFeeling; label: string }[] = [
  { code: "facile", label: "Facile" },
  { code: "giusta", label: "Giusta" },
  { code: "impegnativa", label: "Impegnativa" },
  { code: "troppo", label: "Troppo" },
];

function labelFrom<T extends string>(list: readonly { code: T; label: string }[], code: string | null): string | null {
  return list.find((x) => x.code === code)?.label ?? null;
}

export const waveBandLabel = (c: string | null) => labelFrom(REVIEW_WAVE_BANDS, c);
export const windBandLabel = (c: string | null) => labelFrom(REVIEW_WIND_BANDS, c);
export const seaQualityLabel = (c: string | null) => labelFrom(REVIEW_SEA_QUALITY, c);
export const feelingLabel = (c: string | null) => labelFrom(REVIEW_FEELINGS, c);

export function isReviewWaveBand(v: unknown): v is ReviewWaveBand {
  return REVIEW_WAVE_BANDS.some((b) => b.code === v);
}
