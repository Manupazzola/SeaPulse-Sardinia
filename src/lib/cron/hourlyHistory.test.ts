import { describe, expect, it } from "vitest";
import { daylightHours } from "./dailySummary";
import {
  buildHourlyHistory,
  type HistoryDerivedRow,
  type HistoryMarineRow,
  type HistoryRiskRow,
  type HistorySpot,
  type HistoryWindRow,
} from "./hourlyHistory";

// Li Putzi (circa): vento sulla cella 5, mare sul punto dati 48
const spot: HistorySpot = { id: 57, lat: 41.0, lng: 8.87, grid_cell_id: 5, wave_grid_cell_id: 48 };
const day = "2026-12-21";
const light = daylightHours(spot, day);
const iso = (ms: number) => new Date(ms).toISOString();
const night = Date.parse("2026-12-21T02:00:00Z");

const risk = (t: number, level: string, extra: Partial<HistoryRiskRow> = {}): HistoryRiskRow => ({
  spot_id: 57,
  level_code: level,
  forecast_time: iso(t),
  color: "giallo",
  is_missing: false,
  veto_reason: null,
  ...extra,
});
const derived = (t: number, h: number | null, is_missing = false): HistoryDerivedRow => ({
  spot_id: 57,
  forecast_time: iso(t),
  swell_effective_height_m: h,
  is_missing,
});
const wind = (cell: number, t: number): HistoryWindRow => ({
  grid_cell_id: cell,
  forecast_time: iso(t),
  wind_speed_10m_kt: 17.3,
  wind_direction_10m_deg: 290,
  is_missing: false,
});
const marine = (cell: number, t: number, is_missing = false): HistoryMarineRow => ({
  grid_cell_id: cell,
  forecast_time: iso(t),
  swell_wave_height_m: 1.13,
  swell_wave_direction_deg: 276,
  swell_wave_period_s: 11.7,
  wind_wave_height_m: 3.45,
  wind_wave_direction_deg: 296,
  wave_height_cmems_m: 3.73,
  wave_height_wam_m: 3.1,
  is_missing,
});

describe("buildHourlyHistory", () => {
  it("copia solo le ore di luce, con mare dal punto dati e vento dalla cella dello spot", () => {
    const t = light[3];
    const rows = buildHourlyHistory(
      [spot],
      [risk(t, "principiante", { color: "rosso", veto_reason: "onda" }), risk(t, "praticante"), risk(night, "praticante")],
      [derived(t, 1.41), derived(night, 1.2)],
      [wind(5, t), wind(48, t)],
      [marine(48, t), marine(5, t)],
    );
    expect(rows).toHaveLength(1); // l'ora di notte non entra
    expect(rows[0]).toEqual({
      spot_id: 57,
      forecast_time: iso(t),
      swell_wave_height_m: 1.13,
      swell_wave_direction_deg: 276,
      swell_wave_period_s: 11.7,
      wind_wave_height_m: 3.45,
      wind_wave_direction_deg: 296,
      wave_height_cmems_m: 3.73,
      wave_height_wam_m: 3.1,
      wind_speed_kt: 17.3,
      wind_direction_deg: 290,
      wave_at_spot_m: 1.41,
      beginner_color: "rosso",
      beginner_veto: "onda",
      surfer_color: "giallo",
      surfer_veto: null,
    });
  });

  it("senza punto dati il mare viene dalla cella dello spot", () => {
    const plain: HistorySpot = { ...spot, wave_grid_cell_id: null };
    const t = light[0];
    const rows = buildHourlyHistory([plain], [risk(t, "praticante")], [], [wind(5, t)], [marine(5, t)]);
    expect(rows[0].swell_wave_height_m).toBe(1.13);
  });

  it("dati mancanti restano null, mai un colore o un valore inventato", () => {
    const t = light[1];
    const rows = buildHourlyHistory(
      [spot],
      [risk(t, "praticante", { is_missing: true, color: "rosso" })],
      [derived(t, null, true)],
      [],
      [marine(48, t, true)],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].surfer_color).toBeNull();
    expect(rows[0].beginner_color).toBeNull();
    expect(rows[0].wave_at_spot_m).toBeNull();
    expect(rows[0].swell_wave_height_m).toBeNull();
    expect(rows[0].wind_speed_kt).toBeNull();
  });

  it("nessuna riga per le ore di luce senza rischio né derivato", () => {
    expect(buildHourlyHistory([spot], [], [], [wind(5, light[0])], [marine(48, light[0])])).toEqual([]);
  });
});
