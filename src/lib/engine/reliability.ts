export type ForecastReliability = "alta" | "media" | "bassa";

/** Ore (escluse) fino a cui l'affidabilità è alta, poi media; oltre bassa. */
export const RELIABILITY_HIGH_HOURS = 24;
export const RELIABILITY_MEDIUM_HOURS = 72;

/** Affidabilità della previsione in base a quante ore avanti guarda. */
export function forecastReliability(hoursAhead: number): ForecastReliability {
  if (hoursAhead < RELIABILITY_HIGH_HOURS) return "alta";
  if (hoursAhead < RELIABILITY_MEDIUM_HOURS) return "media";
  return "bassa";
}
