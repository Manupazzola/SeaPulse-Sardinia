/**
 * Fattore di schermatura del Golfo Asinara in funzione della direzione dello swell.
 * Si applica SOLO agli spot con `has_asinara_shielding = true` (Platamona
 * Beachbreak e Torretta); tutti gli altri spot usano lo swell grezzo (fattore 1).
 *
 * Bande a estremo inferiore incluso / estremo superiore escluso, così l'intero
 * cerchio 0-360° è coperto senza sovrapposizioni (il brief non specifica gli
 * estremi esatti delle bande).
 */
export const ASINARA_SHIELDING_BANDS: readonly { fromDeg: number; toDeg: number; factor: number }[] = [
  { fromDeg: 315, toDeg: 345, factor: 0.2 }, // maestrale NW
  { fromDeg: 345, toDeg: 360, factor: 0.45 },
  { fromDeg: 0, toDeg: 45, factor: 0.75 }, // NE
  { fromDeg: 45, toDeg: 90, factor: 0.95 }, // E
];

/** Fuori dalle bande: nessuna riduzione. */
export const ASINARA_UNSHIELDED_FACTOR = 1.0;

export function asinaraShieldingFactor(swellDirectionDeg: number): number {
  const deg = ((swellDirectionDeg % 360) + 360) % 360;
  const band = ASINARA_SHIELDING_BANDS.find((b) => deg >= b.fromDeg && deg < b.toDeg);
  return band ? band.factor : ASINARA_UNSHIELDED_FACTOR;
}

export function effectiveSwellHeight(
  swellHeightM: number,
  swellDirectionDeg: number,
  hasAsinaraShielding: boolean,
): number {
  if (!hasAsinaraShielding) {
    return swellHeightM;
  }
  return swellHeightM * asinaraShieldingFactor(swellDirectionDeg);
}
