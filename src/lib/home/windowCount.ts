import type { BestWindowSummary } from "./bestWindowSummary";
import { SURF_LEVELS, type ByLevel, type SurfLevel } from "./surfLevel";

export type WindowCount = {
  /** Finestre distinte: quelle che si sovrappongono tra livelli valgono una. */
  total: number;
  /** L'unico livello che ne ha, o null se ne hanno entrambi (o nessuno). */
  onlyLevel: SurfLevel | null;
};

/** Quante finestre annunciare all'ospite (riquadro col lucchetto in BestWindowCard). */
export function countWindows(windows: ByLevel<BestWindowSummary[]>): WindowCount {
  const sorted = SURF_LEVELS.flatMap((level) => windows[level]).sort((a, b) => a.startHourOffset - b.startHourOffset);
  let total = 0;
  let end = -Infinity;
  for (const w of sorted) {
    if (w.startHourOffset >= end) total++;
    end = Math.max(end, w.endHourOffset);
  }
  const withWindows = SURF_LEVELS.filter((level) => windows[level].length > 0);
  return { total, onlyLevel: withWindows.length === 1 ? withWindows[0] : null };
}
