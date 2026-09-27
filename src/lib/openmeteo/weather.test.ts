import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchWindForecast } from "./weather";

function fakeResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const fixture = {
  hourly: {
    time: ["2026-09-16T00:00", "2026-09-16T01:00"],
    wind_speed_10m: [3.1, null],
    wind_direction_10m: [176, 184],
    cloud_cover: [12, 14],
    precipitation: [0.0, 0.2],
    precipitation_probability: [5, 20],
    temperature_2m: [21.4, 20.9],
    weather_code: [95, 3],
  },
};

describe("fetchWindForecast", () => {
  it("mappa la risposta Open-Meteo nei campi attesi, preservando i null", async () => {
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse(fixture));
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchWindForecast({ latitude: 40.82, longitude: 8.46, forecastDays: 1 });

    expect(result).toEqual([
      {
        time: "2026-09-16T00:00",
        windSpeed10mKt: 3.1,
        windDirection10mDeg: 176,
        cloudCoverPct: 12,
        precipitationMm: 0.0,
        precipitationProbabilityPct: 5,
        airTemperature2mC: 21.4,
        weatherCode: 95,
      },
      {
        time: "2026-09-16T01:00",
        windSpeed10mKt: null,
        windDirection10mDeg: 184,
        cloudCoverPct: 14,
        precipitationMm: 0.2,
        precipitationProbabilityPct: 20,
        airTemperature2mC: 20.9,
        weatherCode: 3,
      },
    ]);
  });

  it("interroga api.open-meteo.com/v1/forecast chiedendo il vento in nodi", async () => {
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse(fixture));
    vi.stubGlobal("fetch", fetchMock);

    await fetchWindForecast({ latitude: 40.82, longitude: 8.46, forecastDays: 7 });

    const calledUrl = fetchMock.mock.calls[0][0] as URL;
    expect(calledUrl.origin + calledUrl.pathname).toBe("https://api.open-meteo.com/v1/forecast");
    expect(calledUrl.searchParams.get("wind_speed_unit")).toBe("kn");
    expect(calledUrl.searchParams.get("forecast_days")).toBe("7");
  });

  it("lancia un errore se la risposta non ha hourly", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse({})));
    await expect(
      fetchWindForecast({ latitude: 0, longitude: 0, forecastDays: 1 }),
    ).rejects.toThrow();
  });
});
