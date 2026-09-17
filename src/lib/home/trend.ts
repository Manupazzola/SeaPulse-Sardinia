export type Trend = "crescita" | "calo" | "stabile" | null;

/** Sotto questa differenza (m) il trend resta "stabile": evita rumore che fa sballottare le frecce. */
const TREND_EPSILON_M = 0.03;

export function computeTrend(previousHeightM: number | null, currentHeightM: number | null): Trend {
  if (previousHeightM === null || currentHeightM === null) return null;
  const diff = currentHeightM - previousHeightM;
  if (Math.abs(diff) < TREND_EPSILON_M) return "stabile";
  return diff > 0 ? "crescita" : "calo";
}
