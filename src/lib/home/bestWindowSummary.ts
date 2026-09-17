import type { BestWindow } from "@/lib/engine/bestWindow";
import type { DailySunTimes } from "@/lib/openmeteo/weather";
import { hourOffsetToDate } from "./hourOffset";
import { computeTrend, type Trend } from "./trend";

export type DaylightStatus = "full" | "partial" | "none";

export type BestWindowSummary = BestWindow & {
  /** 'none' → il chiamante dovrebbe scartarla (brief: "scarta o segnala"), 'partial' resta visibile ma marcata. */
  daylight: DaylightStatus;
  /** Onda in crescita/calo dal primo all'ultimo campione della finestra. */
  trend: Trend;
};

function overlapMs(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
}

/**
 * Arricchisce le finestre trovate da `findBestWindows` con luce diurna e
 * trend — tenute fuori dal motore puro (bestWindow.ts) perché dipendono da
 * concetti dell'app (fuso orario "adesso", altezza onda) non dal solo
 * algoritmo di scansione colori.
 */
export function summarizeWindows(
  windows: BestWindow[],
  sunTimes: DailySunTimes[],
  waveHeightByHourOffset: Map<number, number | null>,
  now: Date = new Date(),
): BestWindowSummary[] {
  return windows.map((w) => {
    const startMs = hourOffsetToDate(w.startHourOffset, now).getTime();
    const endMs = hourOffsetToDate(w.endHourOffset, now).getTime();
    const totalMs = endMs - startMs;

    let daylightMs = 0;
    for (const day of sunTimes) {
      const sunriseMs = new Date(`${day.sunrise}Z`).getTime();
      const sunsetMs = new Date(`${day.sunset}Z`).getTime();
      daylightMs += overlapMs(startMs, endMs, sunriseMs, sunsetMs);
    }

    const daylight: DaylightStatus = daylightMs <= 0 ? "none" : daylightMs >= totalMs - 1 ? "full" : "partial";

    const firstHour = Math.min(...w.sampleHourOffsets);
    const lastHour = Math.max(...w.sampleHourOffsets);
    const trend = computeTrend(
      waveHeightByHourOffset.get(firstHour) ?? null,
      waveHeightByHourOffset.get(lastHour) ?? null,
    );

    return { ...w, daylight, trend };
  });
}
