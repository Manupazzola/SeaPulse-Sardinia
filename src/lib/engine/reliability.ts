export type ForecastReliability = "alta" | "media" | "bassa";

/** Affidabilità della previsione in base a quante ore avanti guarda. */
export function forecastReliability(hoursAhead: number): ForecastReliability {
  if (hoursAhead < 24) return "alta";
  if (hoursAhead < 72) return "media";
  return "bassa";
}
