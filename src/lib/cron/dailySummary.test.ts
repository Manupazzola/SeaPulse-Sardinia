import { describe, expect, it } from "vitest";
import {
  daylightHours,
  italianDay,
  italianMidnight,
  pruneCutoff,
  summarizeDays,
  type SummaryRiskRow,
  type SummarySpot,
} from "./dailySummary";

// Platamona (circa)
const spot: SummarySpot = { id: 1, lat: 40.82, lng: 8.5, grid_cell_id: 7 };
const iso = (ms: number) => new Date(ms).toISOString().replace(".000Z", "+00:00");

describe("ora italiana", () => {
  it("mezzanotte italiana con ora legale e solare", () => {
    expect(new Date(italianMidnight("2026-07-10")).toISOString()).toBe("2026-07-09T22:00:00.000Z");
    expect(new Date(italianMidnight("2026-12-10")).toISOString()).toBe("2026-12-09T23:00:00.000Z");
    // giorni del cambio d'ora (25/10/2026 e 29/03/2026): mezzanotte ancora con lo scarto vecchio
    expect(new Date(italianMidnight("2026-10-25")).toISOString()).toBe("2026-10-24T22:00:00.000Z");
    expect(new Date(italianMidnight("2026-03-29")).toISOString()).toBe("2026-03-28T23:00:00.000Z");
  });

  it("giorno italiano di un istante UTC", () => {
    expect(italianDay(Date.parse("2026-10-22T22:30:00Z"))).toBe("2026-10-23");
    expect(italianDay(Date.parse("2026-10-22T21:30:00Z"))).toBe("2026-10-22");
  });

  it("taglio: si tengono oggi e i 2 giorni interi prima", () => {
    expect(pruneCutoff(new Date("2026-10-23T13:00:00Z")).toISOString()).toBe("2026-10-20T22:00:00.000Z");
    // poco dopo mezzanotte italiana conta già il giorno nuovo
    expect(pruneCutoff(new Date("2026-10-23T22:10:00Z")).toISOString()).toBe("2026-10-21T22:00:00.000Z");
    // a cavallo del ritorno all'ora solare
    expect(pruneCutoff(new Date("2026-10-27T10:00:00Z")).toISOString()).toBe("2026-10-24T22:00:00.000Z");
  });
});

describe("daylightHours", () => {
  it("d'estate più ore di luce che d'inverno, tutte di giorno", () => {
    const summer = daylightHours(spot, "2026-06-21");
    const winter = daylightHours(spot, "2026-12-21");
    expect(summer.length).toBe(15);
    expect(winter.length).toBe(9);
    // prima ora di luce d'estate: 06:00 italiane = 04:00 UTC (alba ~05:50)
    expect(new Date(summer[0]).toISOString()).toBe("2026-06-21T04:00:00.000Z");
  });
});

describe("summarizeDays", () => {
  const day = "2026-10-20";
  const hours = daylightHours(spot, day);
  const risk = (level: string, t: number, color: SummaryRiskRow["color"], is_missing = false): SummaryRiskRow => ({
    spot_id: 1,
    level_code: level,
    forecast_time: iso(t),
    color,
    is_missing,
  });

  it("conta i colori per livello solo nelle ore di luce, il resto è mancante", () => {
    const night = italianMidnight(day) + 2 * 3_600_000;
    const rows = [
      risk("principiante", hours[0], "verde"),
      risk("principiante", hours[1], "giallo"),
      risk("principiante", hours[2], "rosso", true), // is_missing ⇒ mancante, non rosso
      risk("principiante", night, "verde"), // di notte: non conta
      risk("praticante", hours[0], "rosso"),
      risk("praticante", hours[1], "verde"),
    ];
    const [row] = summarizeDays([spot], rows, [], []);
    expect(row).toMatchObject({
      spot_id: 1,
      day,
      daylight_hours: hours.length,
      beginner_green: 1,
      beginner_yellow: 1,
      beginner_red: 0,
      beginner_missing: hours.length - 2,
      surfer_green: 1,
      surfer_red: 1,
      surfer_missing: hours.length - 2,
      wave_mean_m: null,
      wind_mean_kt: null,
    });
  });

  it("medie di onda e vento solo sulle ore di luce con il dato", () => {
    const derived = [
      { spot_id: 1, forecast_time: iso(hours[0]), swell_effective_height_m: 1, is_missing: false },
      { spot_id: 1, forecast_time: iso(hours[1]), swell_effective_height_m: 2, is_missing: false },
      { spot_id: 1, forecast_time: iso(hours[2]), swell_effective_height_m: null, is_missing: true },
      { spot_id: 1, forecast_time: iso(italianMidnight(day)), swell_effective_height_m: 9, is_missing: false },
    ];
    const wind = [
      { grid_cell_id: 7, forecast_time: iso(hours[0]), wind_speed_10m_kt: 10, is_missing: false },
      { grid_cell_id: 7, forecast_time: iso(hours[1]), wind_speed_10m_kt: 15, is_missing: false },
      { grid_cell_id: 8, forecast_time: iso(hours[2]), wind_speed_10m_kt: 40, is_missing: false }, // altra cella
    ];
    const [row] = summarizeDays([spot], [], derived, wind);
    expect(row.wave_mean_m).toBe(1.5);
    expect(row.wind_mean_kt).toBe(12.5);
  });

  it("un riepilogo per giorno e spot presenti nei dati, niente per spot senza righe", () => {
    const other: SummarySpot = { id: 2, lat: 39.2, lng: 9.2, grid_cell_id: null };
    const nextDay = daylightHours(spot, "2026-10-21");
    const rows = summarizeDays(
      [spot, other],
      [risk("principiante", hours[0], "verde"), risk("principiante", nextDay[0], "verde")],
      [],
      [],
    );
    expect(rows.map((r) => `${r.spot_id} ${r.day}`)).toEqual(["1 2026-10-20", "1 2026-10-21"]);
  });
});
