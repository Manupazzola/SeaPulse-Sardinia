import { describe, expect, it } from "vitest";
import { sunTimes, sunTimesForDay } from "./sunTimes";

const minutes = (iso: string) => Date.parse(`${iso}Z`) / 60_000;

describe("sunTimesForDay", () => {
  it("coincide (±2 min) coi valori Open-Meteo reali per Platamona", () => {
    // risposte Open-Meteo (timezone=UTC) per 40.82, 8.46
    const expected = [
      ["2026-09-17", "2026-09-17T05:08", "2026-09-17T17:32"],
      ["2026-09-18", "2026-09-18T05:09", "2026-09-18T17:30"],
    ];
    for (const [date, sunrise, sunset] of expected) {
      const r = sunTimesForDay(40.82, 8.46, date);
      expect(r.date).toBe(date);
      expect(Math.abs(minutes(r.sunrise) - minutes(sunrise))).toBeLessThanOrEqual(2);
      expect(Math.abs(minutes(r.sunset) - minutes(sunset))).toBeLessThanOrEqual(2);
    }
  });

  it("d'inverno le giornate sono più corte che d'estate", () => {
    const len = (d: string) => {
      const r = sunTimesForDay(39.2, 9.1, d);
      return minutes(r.sunset) - minutes(r.sunrise);
    };
    expect(len("2026-12-21")).toBeLessThan(len("2026-06-21") - 5 * 60);
  });
});

describe("sunTimes", () => {
  it("restituisce un giorno per volta a partire dalla data UTC indicata", () => {
    const r = sunTimes(40.82, 8.46, 3, new Date("2026-09-17T23:30:00Z"));
    expect(r.map((d) => d.date)).toEqual(["2026-09-17", "2026-09-18", "2026-09-19"]);
  });
});
