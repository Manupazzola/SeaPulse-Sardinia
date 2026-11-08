/**
 * Scelte rapide della recensione a fine sessione (Calibrazione S3, 04/11/2026).
 * Tenerle allineate ai CHECK di supabase/migrations/0024_review_calibration.sql.
 * Onda a fasce larghe (decisione dell'autore: chi non è istruttore stima male
 * l'altezza); vento e mare con le stesse scale del diario di calibrazione.
 */
import { SEA_QUALITY, WIND_BANDS, type SeaQuality, type WindBand } from "@/lib/calibration/calibration";
import { t } from "@/lib/i18n/t";

/**
 * Le etichette sono getter sul catalogo dei testi (`src/lib/i18n/`): si
 * leggono nella lingua attiva al momento dell'uso, non a caricamento.
 */
type Option<T extends string> = { readonly code: T; readonly label: string };

function option<T extends string>(code: T, label: () => string): Option<T> {
  return {
    code,
    get label() {
      return label();
    },
  };
}

export type ReviewWaveBand = "piatto" | "0-0.5" | "0.5-1" | "1-1.5" | "1.5-2" | "2+";
export const REVIEW_WAVE_BANDS: readonly Option<ReviewWaveBand>[] = [
  option("piatto", () => t("review.wave.piatto")),
  option("0-0.5", () => t("review.wave.upTo", { max: 0.5 })),
  option("0.5-1", () => t("review.wave.range", { min: 0.5, max: 1 })),
  option("1-1.5", () => t("review.wave.range", { min: 1, max: 1.5 })),
  option("1.5-2", () => t("review.wave.range", { min: 1.5, max: 2 })),
  option("2+", () => t("review.wave.over", { min: 2 })),
];

/** "0–5 nodi" … "25+ nodi": i numeri vengono dai codici di `WIND_BANDS`. */
export const REVIEW_WIND_BANDS: readonly Option<WindBand>[] = WIND_BANDS.map((code) => {
  const [min, max] = code.replace("+", "").split("-").map(Number);
  return option(code, () =>
    max === undefined ? t("review.wind.over", { min }) : t("review.wind.range", { min, max }),
  );
});

/** Stessi codici del diario di calibrazione (`SEA_QUALITY`), etichette dal catalogo. */
export const REVIEW_SEA_QUALITY: readonly Option<SeaQuality>[] = SEA_QUALITY.map(({ code }) =>
  option(code, () => t(`review.sea.${code}`)),
);

export type ReviewFeeling = "facile" | "giusta" | "impegnativa" | "troppo";
export const REVIEW_FEELINGS: readonly Option<ReviewFeeling>[] = (
  ["facile", "giusta", "impegnativa", "troppo"] as const
).map((code) => option(code, () => t(`review.feeling.${code}`)));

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
