import { describe, expect, it } from "vitest";
import { daySunLabels } from "./daylightLabel";
import { sunTimesForDay } from "@/lib/engine/sunTimes";

// Cagliari
const LAT = 39.2;
const LNG = 9.1;

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

describe("daySunLabels", () => {
  it("d'estate (ora legale, UTC+2) mostra alba e tramonto sfasati di 2 ore rispetto all'UTC", () => {
    const now = new Date("2026-07-15T08:00:00Z");
    const utc = sunTimesForDay(LAT, LNG, "2026-07-15");
    const labels = daySunLabels(LAT, LNG, 0, now)!;
    expect(minutes(labels.sunrise)).toBe(minutes(utc.sunrise.slice(11)) + 120);
    expect(minutes(labels.sunset)).toBe(minutes(utc.sunset.slice(11)) + 120);
  });

  it("d'inverno (ora solare, UTC+1) lo sfasamento è di 1 ora", () => {
    const now = new Date("2026-12-10T08:00:00Z");
    const utc = sunTimesForDay(LAT, LNG, "2026-12-10");
    const labels = daySunLabels(LAT, LNG, 0, now)!;
    expect(minutes(labels.sunrise)).toBe(minutes(utc.sunrise.slice(11)) + 60);
    expect(minutes(labels.sunset)).toBe(minutes(utc.sunset.slice(11)) + 60);
  });

  it("segue il giorno scelto sullo slider (il tramonto arriva prima di giorno in giorno in autunno)", () => {
    const now = new Date("2026-10-27T08:00:00Z");
    const today = daySunLabels(LAT, LNG, 0, now)!;
    const in7 = daySunLabels(LAT, LNG, 24 * 7, now)!;
    expect(minutes(in7.sunset)).toBeLessThan(minutes(today.sunset));
  });

  it("dopo la mezzanotte italiana ma ancora giorno UTC precedente resta il giorno italiano", () => {
    // 23:30 UTC del 14/07 = 01:30 italiane del 15/07: l'alba da mostrare è quella del 15
    const now = new Date("2026-07-14T23:30:00Z");
    const utc15 = sunTimesForDay(LAT, LNG, "2026-07-15");
    const labels = daySunLabels(LAT, LNG, 0, now)!;
    expect(minutes(labels.sunrise)).toBe(minutes(utc15.sunrise.slice(11)) + 120);
  });
});
