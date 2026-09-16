/**
 * Fattore di schermatura del Golfo Asinara in funzione della direzione dello swell.
 * Si applica SOLO agli spot con `has_asinara_shielding = true` (Platamona
 * Beachbreak e Torretta); tutti gli altri spot usano lo swell grezzo (fattore 1).
 *
 * Bande a estremo inferiore incluso / estremo superiore escluso, così l'intero
 * cerchio 0-360° è coperto senza sovrapposizioni (il brief non specifica gli
 * estremi esatti delle bande).
 */
export function asinaraShieldingFactor(swellDirectionDeg: number): number {
  const deg = ((swellDirectionDeg % 360) + 360) % 360;

  if (deg >= 315 && deg < 345) return 0.2; // maestrale NW
  if (deg >= 345 && deg < 360) return 0.45;
  if (deg >= 0 && deg < 45) return 0.75; // NE
  if (deg >= 45 && deg < 90) return 0.95; // E
  return 1.0;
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
