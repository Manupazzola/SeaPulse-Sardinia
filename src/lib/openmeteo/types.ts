/**
 * Un valore `null` significa dato assente per quell'ora in quella variabile
 * (Open-Meteo lo restituisce così sui buchi di modello) — non va mai
 * confuso con uno zero: "mai un dato falso spacciato per vero".
 */
export type MarineHourlyRecord = {
  time: string; // ISO 8601 UTC, es. "2026-09-16T00:00"
  /** Altezza onda significativa combinata (swell+wind wave): usata per kayak/SUP. */
  waveHeightM: number | null;
  waveDirectionDeg: number | null;
  swellWaveHeightM: number | null;
  swellWaveDirectionDeg: number | null;
  swellWavePeriodS: number | null;
  windWaveHeightM: number | null;
  windWaveDirectionDeg: number | null;
  /** Grezzo in km/h: la conversione in nodi è responsabilità del motore (src/lib/engine/units.ts). */
  oceanCurrentVelocityKmh: number | null;
  oceanCurrentDirectionDeg: number | null;
  seaWaterTemperatureC: number | null;
};

export type WindHourlyRecord = {
  time: string;
  /** Già in nodi: richiesto a Open-Meteo con wind_speed_unit=kn. */
  windSpeed10mKt: number | null;
  windDirection10mDeg: number | null;
  cloudCoverPct: number | null;
  precipitationMm: number | null;
  precipitationProbabilityPct: number | null;
  /** Temperatura aria a 2m — non del mare (vedi seaWaterTemperatureC in MarineHourlyRecord). */
  airTemperature2mC: number | null;
  /** Codice meteo WMO: 95-99 = temporale (vedi src/lib/engine/thunderstorm.ts). */
  weatherCode: number | null;
};

export type ForecastRequest = {
  latitude: number;
  longitude: number;
  /** Giorni di previsione da oggi, 1-8 per la Marine API, 1-16 per la Weather API. */
  forecastDays: number;
};
