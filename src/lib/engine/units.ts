const KM_PER_NAUTICAL_MILE = 1.852;

/** Open-Meteo restituisce la corrente in km/h; il motore lavora in nodi. */
export function kmhToKnots(speedKmh: number): number {
  return speedKmh / KM_PER_NAUTICAL_MILE;
}
