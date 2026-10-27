import { describe, expect, it } from "vitest";
import { summarizeWindows } from "./bestWindowSummary";
import type { BestWindow } from "@/lib/engine/bestWindow";
import type { DailySunTimes } from "@/lib/forecast/types";

const NOW = new Date("2026-09-17T00:00:00Z"); // mezzanotte, per offset puliti

const sunTimes: DailySunTimes[] = [
  { date: "2026-09-17", sunrise: "2026-09-17T05:00", sunset: "2026-09-17T18:00" },
  { date: "2026-09-18", sunrise: "2026-09-18T05:00", sunset: "2026-09-18T18:00" },
];

function window(startHourOffset: number, endHourOffset: number, sampleHourOffsets: number[]): BestWindow {
  return {
    startHourOffset,
    endHourOffset,
    durationMinutes: (endHourOffset - startHourOffset) * 60,
    sampleHourOffsets,
  };
}

describe("summarizeWindows", () => {
  it("daylight 'full' quando la finestra è interamente tra alba e tramonto", () => {
    // 09:00-13:00 locali (offset 9-13 da mezzanotte), ben dentro 05:00-18:00
    const result = summarizeWindows([window(9, 13, [9, 10, 11, 12])], sunTimes, new Map(), NOW);
    expect(result[0].daylight).toBe("full");
  });

  it("daylight 'none' quando la finestra è tutta notturna", () => {
    // 01:00-03:00, ben prima dell'alba delle 05:00
    const result = summarizeWindows([window(1, 3, [1, 2])], sunTimes, new Map(), NOW);
    expect(result[0].daylight).toBe("none");
  });

  it("daylight 'partial' quando la finestra attraversa l'alba", () => {
    // 04:00-06:00: un'ora di buio + un'ora di luce
    const result = summarizeWindows([window(4, 6, [4, 5])], sunTimes, new Map(), NOW);
    expect(result[0].daylight).toBe("partial");
  });

  it("riporta alba e tramonto del giorno della finestra", () => {
    const result = summarizeWindows([window(9, 13, [9, 10, 11, 12])], sunTimes, new Map(), NOW);
    expect(result[0].sunriseMs).toBe(Date.parse("2026-09-17T05:00:00Z"));
    expect(result[0].sunsetMs).toBe(Date.parse("2026-09-17T18:00:00Z"));
    expect(result[0].lightFromMs).toBeNull();
    expect(result[0].lightUntilMs).toBeNull();
  });

  it("finestra che attraversa l'alba: luce dalle 05:00", () => {
    const result = summarizeWindows([window(4, 6, [4, 5])], sunTimes, new Map(), NOW);
    expect(result[0].lightFromMs).toBe(Date.parse("2026-09-17T05:00:00Z"));
    expect(result[0].lightUntilMs).toBeNull();
  });

  it("finestra che attraversa il tramonto: luce fino alle 18:00", () => {
    const result = summarizeWindows([window(17, 19, [17, 18])], sunTimes, new Map(), NOW);
    expect(result[0].lightUntilMs).toBe(Date.parse("2026-09-17T18:00:00Z"));
    expect(result[0].lightFromMs).toBeNull();
  });

  it("finestra notturna: nessun alba/tramonto", () => {
    const result = summarizeWindows([window(1, 3, [1, 2])], sunTimes, new Map(), NOW);
    expect(result[0].sunriseMs).toBeNull();
    expect(result[0].sunsetMs).toBeNull();
  });

  it("finestra oltre le 24 ore: niente alba/tramonto (coprirebbe più giorni)", () => {
    const samples = Array.from({ length: 30 }, (_, i) => 5 + i);
    const result = summarizeWindows([window(5, 35, samples)], sunTimes, new Map(), NOW);
    expect(result[0].daylight).not.toBe("none");
    expect(result[0].sunriseMs).toBeNull();
    expect(result[0].sunsetMs).toBeNull();
    expect(result[0].lightFromMs).toBeNull();
    expect(result[0].lightUntilMs).toBeNull();
  });

  it("calcola il trend confrontando altezza onda al primo e ultimo campione", () => {
    const heights = new Map([
      [9, 0.5],
      [12, 0.9],
    ]);
    const result = summarizeWindows([window(9, 13, [9, 10, 11, 12])], sunTimes, heights, NOW);
    expect(result[0].trend).toBe("crescita");
  });

  it("trend null se manca l'altezza per uno dei due estremi", () => {
    const result = summarizeWindows([window(9, 13, [9, 10, 11, 12])], sunTimes, new Map(), NOW);
    expect(result[0].trend).toBeNull();
  });
});
