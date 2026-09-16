/**
 * Verifica se la direzione dello swell rientra nella finestra di esposizione dello
 * spot. `wraps` gestisce le finestre che attraversano 360°/0° (es. 340°-020°).
 */
export function isWithinSwellWindow(
  swellDirectionDeg: number,
  windowMinDeg: number,
  windowMaxDeg: number,
  wraps: boolean,
): boolean {
  const deg = ((swellDirectionDeg % 360) + 360) % 360;

  if (!wraps) {
    return deg >= windowMinDeg && deg <= windowMaxDeg;
  }
  return deg >= windowMinDeg || deg <= windowMaxDeg;
}
