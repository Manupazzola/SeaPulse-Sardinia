import type { WindClassification } from "@/types/engine";

/** Differenza angolare minima tra due direzioni, sempre in [0, 180]. */
export function angularDifference(deg1: number, deg2: number): number {
  const diff = Math.abs(deg1 - deg2) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/**
 * Vento relativo alla costa: `bearingDeg` è il bearing dello spot/zona, cioè la
 * direzione verso il mare aperto. Vento che spira DA quella direzione (angolo
 * ~0° rispetto al bearing) arriva dal mare verso riva → onshore.
 */
export function classifyWind(
  windDirectionDeg: number,
  bearingDeg: number,
): { angleDiff: number; classification: WindClassification } {
  const angleDiff = angularDifference(windDirectionDeg, bearingDeg);

  if (angleDiff < 40) {
    return { angleDiff, classification: "onshore" };
  }
  if (angleDiff < 140) {
    return { angleDiff, classification: "cross-shore" };
  }
  return { angleDiff, classification: "offshore" };
}
