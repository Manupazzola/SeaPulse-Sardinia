import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchMarineForecast } from "./marine";

function fakeResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

// Forma reale della risposta Open-Meteo Marine (catturata via curl), ridotta a 2 ore
// con un buco iniettato su swell_wave_height per verificare che resti null.
const fixture = {
  hourly: {
    time: ["2026-09-16T00:00", "2026-09-16T01:00"],
    wave_height: [0.3, 0.28],
    wave_direction: [280, 279],
    swell_wave_height: [0.22, null],
    swell_wave_direction: [278, 278],
    swell_wave_period: [3.9, 3.95],
    wind_wave_height: [0.0, 0.0],
    wind_wave_direction: [72, 13],
    ocean_current_velocity: [0.1, 0.1], // km/h, default: nessun wind_speed_unit passato
    ocean_current_direction: [270, 270],
    sea_surface_temperature: [27.0, 27.0],
  },
};

describe("fetchMarineForecast", () => {
  it("mappa la risposta Open-Meteo nei campi attesi, preservando i null", async () => {
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse(fixture));
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchMarineForecast({ latitude: 40.82, longitude: 8.46, forecastDays: 1 });

    expect(result).toEqual([
      {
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
      },
      {
        time: "2026-09-16T01:00",
        waveHeightM: 0.28,
        waveDirectionDeg: 279,
        swellWaveHeightM: null,
        swellWaveDirectionDeg: 278,
        swellWavePeriodS: 3.95,
        windWaveHeightM: 0.0,
        windWaveDirectionDeg: 13,
        oceanCurrentVelocityKmh: 0.1,
        oceanCurrentDirectionDeg: 270,
        seaWaterTemperatureC: 27.0,
      },
    ]);
  });

  it("interroga marine-api.open-meteo.com senza wind_speed_unit (corrente resta km/h)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse(fixture));
    vi.stubGlobal("fetch", fetchMock);

    await fetchMarineForecast({ latitude: 40.82, longitude: 8.46, forecastDays: 3 });

    const calledUrl = fetchMock.mock.calls[0][0] as URL;
    expect(calledUrl.origin + calledUrl.pathname).toBe("https://marine-api.open-meteo.com/v1/marine");
    expect(calledUrl.searchParams.get("wind_speed_unit")).toBeNull();
    expect(calledUrl.searchParams.get("forecast_days")).toBe("3");
  });

  it("lancia un errore se la risposta non ha hourly", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse({})));
    await expect(
      fetchMarineForecast({ latitude: 0, longitude: 0, forecastDays: 1 }),
    ).rejects.toThrow();
  });
});
