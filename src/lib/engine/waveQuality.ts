/**
 * Rapporto wind_wave/swell: quanto il vento locale sta "sporcando" l'onda di fondo.
 * Ritorna null se lo swell è piatto (0m): il rapporto non è definito, non è "infinito".
 */
export function windWaveToSwellRatio(
  windWaveHeightM: number,
  swellHeightM: number,
): number | null {
  if (swellHeightM <= 0) {
    return null;
  }
  return windWaveHeightM / swellHeightM;
}
