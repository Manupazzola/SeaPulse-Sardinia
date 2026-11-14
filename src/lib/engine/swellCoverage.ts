/**
 * Copertura per spot (14/11/2026): quanta parte dello swell del largo arriva allo
 * spot, per direzione di provenienza. 72 fattori da 0 a 1, uno ogni 5° (indice 0 =
 * swell da nord, 1 = da 5°, … 71 = da 355°), calcolati dalla linea di costa nei
 * file dell'autore (`COSE DA UMANO/SeaPulse_copertura/`, riga "mare_lungo") e
 * salvati in `spots.swell_coverage`.
 *
 * Stessa logica della schermatura dell'Asinara (swell × fattore), ma per ogni spot
 * e continua: tra due valori si interpola in modo lineare, in cerchio (dopo 355°
 * si torna a 0°). Dove c'è la copertura, la tabella dell'Asinara non si applica.
 * Stima geometrica senza batimetria (±10–15 punti): da confrontare col mare vero.
 */
export const COVERAGE_STEP_DEG = 5;
export const COVERAGE_POINTS = 360 / COVERAGE_STEP_DEG;

/** Un valore letto dal DB è una copertura usabile: 72 numeri tra 0 e 1. */
export function isSwellCoverage(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === COVERAGE_POINTS &&
    value.every((f) => typeof f === "number" && Number.isFinite(f) && f >= 0 && f <= 1)
  );
}

/** Dal DB (jsonb) al motore: una copertura strana vale "nessuna copertura", mai un fattore inventato. */
export function swellCoverageOrNull(value: unknown): number[] | null {
  return isSwellCoverage(value) ? value : null;
}

export function swellCoverageFactor(coverage: readonly number[], swellDirectionDeg: number): number {
  const deg = ((swellDirectionDeg % 360) + 360) % 360;
  const pos = deg / COVERAGE_STEP_DEG;
  const lower = Math.floor(pos) % COVERAGE_POINTS;
  const upper = (lower + 1) % COVERAGE_POINTS;
  const t = pos - Math.floor(pos);
  return coverage[lower] * (1 - t) + coverage[upper] * t;
}
