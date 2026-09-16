import { openMeteoGet, readHourlySeries, readTimeSeries } from "./client";
import type { ForecastRequest, MarineHourlyRecord } from "./types";

const MARINE_BASE_URL = "https://marine-api.open-meteo.com/v1/marine";

const HOURLY_VARS = [
  "wave_height",
  "wave_direction",
  "swell_wave_height",
  "swell_wave_direction",
  "swell_wave_period",
  "wind_wave_height",
  "wind_wave_direction",
  "ocean_current_velocity",
  "ocean_current_direction",
  "sea_surface_temperature",
] as const;

/**
 * Corrente volutamente lasciata in km/h (default Open-Meteo): la conversione in
 * nodi è il lavoro esplicito del motore (src/lib/engine/units.ts), non di questo
 * client, per non duplicare quella logica in due posti.
 */
export async function fetchMarineForecast(
  request: ForecastRequest,
): Promise<MarineHourlyRecord[]> {
  const body = (await openMeteoGet(MARINE_BASE_URL, {
    latitude: request.latitude,
    longitude: request.longitude,
    hourly: HOURLY_VARS.join(","),
    forecast_days: request.forecastDays,
    timezone: "UTC",
  })) as { hourly?: Record<string, unknown> };

  if (!body.hourly) {
    throw new Error("Risposta Open-Meteo Marine senza campo hourly");
  }
  const { hourly } = body;
  const time = readTimeSeries(hourly);
  const n = time.length;

  const waveHeightM = readHourlySeries(hourly, "wave_height", n);
  const waveDirectionDeg = readHourlySeries(hourly, "wave_direction", n);
  const swellWaveHeightM = readHourlySeries(hourly, "swell_wave_height", n);
  const swellWaveDirectionDeg = readHourlySeries(hourly, "swell_wave_direction", n);
  const swellWavePeriodS = readHourlySeries(hourly, "swell_wave_period", n);
  const windWaveHeightM = readHourlySeries(hourly, "wind_wave_height", n);
  const windWaveDirectionDeg = readHourlySeries(hourly, "wind_wave_direction", n);
  const oceanCurrentVelocityKmh = readHourlySeries(hourly, "ocean_current_velocity", n);
  const oceanCurrentDirectionDeg = readHourlySeries(hourly, "ocean_current_direction", n);
  const seaWaterTemperatureC = readHourlySeries(hourly, "sea_surface_temperature", n);

  return time.map((t, i) => ({
    time: t,
    waveHeightM: waveHeightM[i],
    waveDirectionDeg: waveDirectionDeg[i],
    swellWaveHeightM: swellWaveHeightM[i],
    swellWaveDirectionDeg: swellWaveDirectionDeg[i],
    swellWavePeriodS: swellWavePeriodS[i],
    windWaveHeightM: windWaveHeightM[i],
    windWaveDirectionDeg: windWaveDirectionDeg[i],
    oceanCurrentVelocityKmh: oceanCurrentVelocityKmh[i],
    oceanCurrentDirectionDeg: oceanCurrentDirectionDeg[i],
    seaWaterTemperatureC: seaWaterTemperatureC[i],
  }));
}
