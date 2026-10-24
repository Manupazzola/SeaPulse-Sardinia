import type { MarineHourlyRecord, WindHourlyRecord } from "@/lib/forecast/types";
import type { MarineCacheInsert, WindCacheInsert } from "./repository";

/**
 * I dati (in UTC) hanno il formato "2026-09-16T00:00", senza offset:
 * Postgres lo interpreterebbe nel timezone di sessione invece che UTC. La "Z"
 * esplicita lo rende inequivocabile.
 */
export function toUtcTimestamp(time: string): string {
  return `${time}Z`;
}

function allNull(values: (number | null)[]): boolean {
  return values.every((v) => v === null);
}

export function buildMarineCacheRow(gridCellId: number, record: MarineHourlyRecord): MarineCacheInsert {
  const values = [
    record.swellWaveHeightM,
    record.swellWaveDirectionDeg,
    record.swellWavePeriodS,
    record.windWaveHeightM,
    record.windWaveDirectionDeg,
    record.oceanCurrentVelocityKmh,
    record.oceanCurrentDirectionDeg,
    record.seaWaterTemperatureC,
  ];
  return {
    grid_cell_id: gridCellId,
    forecast_time: toUtcTimestamp(record.time),
    swell_wave_height_m: record.swellWaveHeightM,
    swell_wave_direction_deg: record.swellWaveDirectionDeg,
    swell_wave_period_s: record.swellWavePeriodS,
    wind_wave_height_m: record.windWaveHeightM,
    wind_wave_direction_deg: record.windWaveDirectionDeg,
    ocean_current_velocity_kmh: record.oceanCurrentVelocityKmh,
    ocean_current_direction_deg: record.oceanCurrentDirectionDeg,
    sea_water_temperature_c: record.seaWaterTemperatureC,
    // per l'indice di accordo tra modelli: informativi, non contano per is_missing
    wave_height_cmems_m: record.waveHeightM,
    wave_height_wam_m: record.waveHeightWamM ?? null,
    is_missing: allNull(values),
  };
}

export function buildWindCacheRow(gridCellId: number, record: WindHourlyRecord): WindCacheInsert {
  const values = [record.windSpeed10mKt, record.windDirection10mDeg, record.cloudCoverPct, record.precipitationMm];
  return {
    grid_cell_id: gridCellId,
    forecast_time: toUtcTimestamp(record.time),
    wind_speed_10m_kt: record.windSpeed10mKt,
    wind_direction_10m_deg: record.windDirection10mDeg,
    cloud_cover_pct: record.cloudCoverPct,
    precipitation_mm: record.precipitationMm,
    // Non contano per is_missing: vento/nuvole/pioggia restano la sorgente di
    // verità per "dato assente", probabilità pioggia e temperatura aria sono
    // extra informativi.
    precipitation_probability_pct: record.precipitationProbabilityPct,
    air_temperature_2m_c: record.airTemperature2mC,
    weather_code: record.weatherCode,
    // vento di ogni modello per l'indice di accordo, informativo come sopra
    wind_kt_icon2i: record.windByModel?.icon2i.speedKt ?? null,
    wind_kt_iconeu: record.windByModel?.iconeu.speedKt ?? null,
    wind_kt_ecmwf: record.windByModel?.ecmwf.speedKt ?? null,
    wind_dir_icon2i_deg: record.windByModel?.icon2i.dirDeg ?? null,
    wind_dir_iconeu_deg: record.windByModel?.iconeu.dirDeg ?? null,
    wind_dir_ecmwf_deg: record.windByModel?.ecmwf.dirDeg ?? null,
    is_missing: allNull(values),
  };
}
