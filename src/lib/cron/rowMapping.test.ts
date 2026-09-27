import { describe, expect, it } from "vitest";
import { buildMarineCacheRow, buildWindCacheRow, toUtcTimestamp } from "./rowMapping";
import type { MarineHourlyRecord, WindHourlyRecord } from "@/lib/openmeteo/types";

describe("toUtcTimestamp", () => {
  it("aggiunge Z esplicito per evitare ambiguità di timezone", () => {
    expect(toUtcTimestamp("2026-09-16T00:00")).toBe("2026-09-16T00:00Z");
  });
});

describe("buildMarineCacheRow", () => {
  const full: MarineHourlyRecord = {
    time: "2026-09-16T00:00",
    waveHeightM: 0.3,
    waveDirectionDeg: 280,
    swellWaveHeightM: 0.22,
    swellWaveDirectionDeg: 278,
    swellWavePeriodS: 3.9,
    windWaveHeightM: 0.0,
    windWaveDirectionDeg: 72,
    oceanCurrentVelocityKmh: 0.1,
    oceanCurrentDirectionDeg: 270,
    seaWaterTemperatureC: 27.0,
  };

  it("mappa i campi e imposta is_missing false quando i dati ci sono", () => {
    const row = buildMarineCacheRow(1, full);
    expect(row.grid_cell_id).toBe(1);
    expect(row.forecast_time).toBe("2026-09-16T00:00Z");
    expect(row.swell_wave_height_m).toBe(0.22);
    expect(row.is_missing).toBe(false);
  });

  it("is_missing è true solo quando TUTTE le variabili sono null (riga inutilizzabile)", () => {
    const partial: MarineHourlyRecord = { ...full, swellWaveHeightM: null };
    expect(buildMarineCacheRow(1, partial).is_missing).toBe(false); // parziale, non tutto vuoto

    const empty: MarineHourlyRecord = {
      time: full.time,
      waveHeightM: null,
      waveDirectionDeg: null,
      swellWaveHeightM: null,
      swellWaveDirectionDeg: null,
      swellWavePeriodS: null,
      windWaveHeightM: null,
      windWaveDirectionDeg: null,
      oceanCurrentVelocityKmh: null,
      oceanCurrentDirectionDeg: null,
      seaWaterTemperatureC: null,
    };
    expect(buildMarineCacheRow(1, empty).is_missing).toBe(true);
  });
});

describe("buildWindCacheRow", () => {
  it("mappa i campi e imposta is_missing correttamente", () => {
    const record: WindHourlyRecord = {
      time: "2026-09-16T00:00",
      windSpeed10mKt: 3.1,
      windDirection10mDeg: 176,
      cloudCoverPct: 12,
      precipitationMm: 0,
      precipitationProbabilityPct: 5,
      airTemperature2mC: 21.4,
      weatherCode: 95,
    };
    const row = buildWindCacheRow(2, record);
    expect(row).toEqual({
      grid_cell_id: 2,
      forecast_time: "2026-09-16T00:00Z",
      wind_speed_10m_kt: 3.1,
      wind_direction_10m_deg: 176,
      cloud_cover_pct: 12,
      precipitation_mm: 0,
      precipitation_probability_pct: 5,
      air_temperature_2m_c: 21.4,
      weather_code: 95,
      is_missing: false,
    });
  });
});
