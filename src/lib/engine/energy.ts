const ENERGY_CONSTANT = 15;
export const ENERGY_WARNING_THRESHOLD_KJ = 1000;

/**
 * Energia dell'onda in kJ. Costante 15 validata confrontando con scale reali
 * del settore (Surf-Forecast/Surfline). Va SEMPRE calcolata sull'onda effettiva
 * (altezza post-schermatura per Platamona), mai sul dato grezzo.
 */
export function waveEnergyKj(effectiveHeightM: number, periodS: number): number {
  return ENERGY_CONSTANT * effectiveHeightM ** 2 * periodS;
}

export function isHeavyEnergy(energyKj: number): boolean {
  return energyKj >= ENERGY_WARNING_THRESHOLD_KJ;
}
