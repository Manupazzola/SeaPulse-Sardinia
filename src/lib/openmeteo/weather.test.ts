import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchDailySunTimes, fetchWindForecast } from "./weather";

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
      },
      {
        time: "2026-09-16T01:00",
        windSpeed10mKt: null,
        windDirection10mDeg: 184,
        cloudCoverPct: 14,
        precipitationMm: 0.2,
        precipitationProbabilityPct: 20,
        airTemperature2mC: 20.9,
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

describe("fetchDailySunTimes", () => {
  const dailyFixture = {
    daily: {
      time: ["2026-09-17", "2026-09-18"],
      sunrise: ["2026-09-17T05:08", "2026-09-18T05:09"],
      sunset: ["2026-09-17T17:32", "2026-09-18T17:30"],
    },
  };

  it("mappa la risposta daily in un array {date, sunrise, sunset}", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse(dailyFixture)));

    const result = await fetchDailySunTimes({ latitude: 40.82, longitude: 8.46, forecastDays: 2 });

    expect(result).toEqual([
      { date: "2026-09-17", sunrise: "2026-09-17T05:08", sunset: "2026-09-17T17:32" },
      { date: "2026-09-18", sunrise: "2026-09-18T05:09", sunset: "2026-09-18T17:30" },
    ]);
  });

  it("lancia un errore se la risposta non ha daily", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse({})));
    await expect(
      fetchDailySunTimes({ latitude: 0, longitude: 0, forecastDays: 1 }),
    ).rejects.toThrow();
  });
});
