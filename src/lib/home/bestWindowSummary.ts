import type { BestWindow } from "@/lib/engine/bestWindow";
import type { DailySunTimes } from "@/lib/forecast/types";
import { hourOffsetToDate } from "./hourOffset";
import { computeTrend, type Trend } from "./trend";

/** Oltre questa durata una finestra copre più giorni: alba e tramonto di uno solo sarebbero fuorvianti. */
const MAX_SUN_LINE_MINUTES = 24 * 60;

export type DaylightStatus = "full" | "partial" | "none";

export type BestWindowSummary = BestWindow & {
  /** 'none' → il chiamante dovrebbe scartarla (brief: "scarta o segnala"), 'partial' resta visibile ma marcata. */
  daylight: DaylightStatus;
  /** Onda in crescita/calo dal primo all'ultimo campione della finestra. */
  trend: Trend;
  /** Alba e tramonto (ms) del giorno che la finestra copre di più; null se è tutta col buio. */
  sunriseMs: number | null;
  sunsetMs: number | null;
  /** Finestra 'partial': da quando c'è luce / fino a quando c'è luce (ms), se il buio tocca l'inizio o la fine. */
  lightFromMs: number | null;
  lightUntilMs: number | null;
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
    let bestOverlapMs = 0;
    let sunriseMs: number | null = null;
    let sunsetMs: number | null = null;
    for (const day of sunTimes) {
      const dayRiseMs = new Date(`${day.sunrise}Z`).getTime();
      const daySetMs = new Date(`${day.sunset}Z`).getTime();
      const overlap = overlapMs(startMs, endMs, dayRiseMs, daySetMs);
      daylightMs += overlap;
      if (overlap > bestOverlapMs) {
        bestOverlapMs = overlap;
        sunriseMs = dayRiseMs;
        sunsetMs = daySetMs;
      }
    }

    const daylight: DaylightStatus = daylightMs <= 0 ? "none" : daylightMs >= totalMs - 1 ? "full" : "partial";

    const firstHour = Math.min(...w.sampleHourOffsets);
    const lastHour = Math.max(...w.sampleHourOffsets);
    const trend = computeTrend(
      waveHeightByHourOffset.get(firstHour) ?? null,
      waveHeightByHourOffset.get(lastHour) ?? null,
    );

    // finestra di più giorni: nessun alba/tramonto da mostrare (il giudizio sulla luce resta in `daylight`)
    if (w.durationMinutes > MAX_SUN_LINE_MINUTES) {
      return { ...w, daylight, trend, sunriseMs: null, sunsetMs: null, lightFromMs: null, lightUntilMs: null };
    }

    // il buio tocca l'inizio (prima dell'alba) e/o la fine (dopo il tramonto)
    const lightFromMs = daylight === "partial" && sunriseMs !== null && startMs < sunriseMs ? sunriseMs : null;
    const lightUntilMs = daylight === "partial" && sunsetMs !== null && endMs > sunsetMs ? sunsetMs : null;

    return { ...w, daylight, trend, sunriseMs, sunsetMs, lightFromMs, lightUntilMs };
  });
}
