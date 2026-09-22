import { openMeteoGet, readHourlySeries, readTimeSeries } from "./client";
import type { ForecastRequest, WindHourlyRecord } from "./types";

const WEATHER_BASE_URL = "https://api.open-meteo.com/v1/forecast";

export type DailySunTimes = {
  /** Data locale (YYYY-MM-DD) del giorno solare, non un timestamp orario. */
  date: string;
  sunrise: string;
  sunset: string;
};

const HOURLY_VARS = [
  "wind_speed_10m",
  "wind_direction_10m",
  "cloud_cover",
  "precipitation",
  "precipitation_probability",
  "temperature_2m",
] as const;

export async function fetchWindForecast(request: ForecastRequest): Promise<WindHourlyRecord[]> {
  const body = (await openMeteoGet(WEATHER_BASE_URL, {
    latitude: request.latitude,
    longitude: request.longitude,
    hourly: HOURLY_VARS.join(","),
    forecast_days: request.forecastDays,
    timezone: "UTC",
    wind_speed_unit: "kn",
  })) as { hourly?: Record<string, unknown> };

  if (!body.hourly) {
    throw new Error("Risposta Open-Meteo Weather senza campo hourly");
  }
  const { hourly } = body;
  const time = readTimeSeries(hourly);
  const n = time.length;

  const windSpeed10mKt = readHourlySeries(hourly, "wind_speed_10m", n);
  const windDirection10mDeg = readHourlySeries(hourly, "wind_direction_10m", n);
  const cloudCoverPct = readHourlySeries(hourly, "cloud_cover", n);
  const precipitationMm = readHourlySeries(hourly, "precipitation", n);
  const precipitationProbabilityPct = readHourlySeries(hourly, "precipitation_probability", n);
  const airTemperature2mC = readHourlySeries(hourly, "temperature_2m", n);

  return time.map((t, i) => ({
    time: t,
    windSpeed10mKt: windSpeed10mKt[i],
    windDirection10mDeg: windDirection10mDeg[i],
    cloudCoverPct: cloudCoverPct[i],
    precipitationMm: precipitationMm[i],
    precipitationProbabilityPct: precipitationProbabilityPct[i],
    airTemperature2mC: airTemperature2mC[i],
  }));
}

/**
 * Alba/tramonto per la scansione "finestra migliore del giorno" (brief: scarta
 * o segnala finestre fuori dalle ore di luce). Chiamata diretta client-side
 * (non passa dal cron): è un dato che cambia lentamente giorno per giorno,
 * non serve cache dedicata, ed è pubblica senza chiave.
 */
export async function fetchDailySunTimes(request: ForecastRequest): Promise<DailySunTimes[]> {
  const body = (await openMeteoGet(WEATHER_BASE_URL, {
    latitude: request.latitude,
    longitude: request.longitude,
    daily: "sunrise,sunset",
    forecast_days: request.forecastDays,
    timezone: "UTC",
  })) as { daily?: Record<string, unknown> };

  if (!body.daily) {
    throw new Error("Risposta Open-Meteo Weather senza campo daily");
  }
  const { daily } = body;
  const dates = daily.time;
  const sunrises = daily.sunrise;
  const sunsets = daily.sunset;
  if (!Array.isArray(dates) || !Array.isArray(sunrises) || !Array.isArray(sunsets)) {
    throw new Error("Campi daily.time/sunrise/sunset mancanti o non validi");
  }

  return dates.map((date: unknown, i: number) => ({
    date: String(date),
    sunrise: String(sunrises[i]),
    sunset: String(sunsets[i]),
  }));
}
