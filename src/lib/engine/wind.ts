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
/** Angolo vento–bearing (gradi, escluso) sotto cui il vento è onshore; da qui a CROSS è cross-shore, oltre offshore. */
export const ONSHORE_MAX_ANGLE_DEG = 40;
export const CROSS_SHORE_MAX_ANGLE_DEG = 140;

export function classifyWind(
  windDirectionDeg: number,
  bearingDeg: number,
): { angleDiff: number; classification: WindClassification } {
  const angleDiff = angularDifference(windDirectionDeg, bearingDeg);

  if (angleDiff < ONSHORE_MAX_ANGLE_DEG) {
    return { angleDiff, classification: "onshore" };
  }
  if (angleDiff < CROSS_SHORE_MAX_ANGLE_DEG) {
    return { angleDiff, classification: "cross-shore" };
  }
  return { angleDiff, classification: "offshore" };
}
