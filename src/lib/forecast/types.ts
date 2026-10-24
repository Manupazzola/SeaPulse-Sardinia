/**
 * Un valore `null` significa dato assente per quell'ora in quella variabile
 * (i modelli lo restituiscono così sui buchi di dato) — non va mai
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
  /** Altezza onda significativa di ECMWF WAM, solo per l'indice di accordo
   *  (`waveHeightM` è quella di Copernicus). Assente se la fonte non la dà. */
  waveHeightWamM?: number | null;
};

export type WindHourlyRecord = {
  time: string;
  /** Già in nodi. */
  windSpeed10mKt: number | null;
  windDirection10mDeg: number | null;
  cloudCoverPct: number | null;
  precipitationMm: number | null;
  precipitationProbabilityPct: number | null;
  /** Temperatura aria a 2m — non del mare (vedi seaWaterTemperatureC in MarineHourlyRecord). */
  airTemperature2mC: number | null;
  /** Codice meteo WMO: 95-99 = temporale (vedi src/lib/engine/thunderstorm.ts). */
  weatherCode: number | null;
  /** Vento di ciascun modello, solo per l'indice di accordo (src/lib/engine/modelAgreement.ts):
   *  la serie sopra è quella fusa. Assente se la fonte non la dà. */
  windByModel?: Record<"icon2i" | "iconeu" | "ecmwf", { speedKt: number | null; dirDeg: number | null }>;
};

export type ForecastRequest = {
  latitude: number;
  longitude: number;
  /** Giorni di previsione da oggi, la pipeline a dati aperti ne copre 8 (adesso + 7 giorni). */
  forecastDays: number;
};

export type DailySunTimes = {
  /** Data locale (YYYY-MM-DD) del giorno solare, non un timestamp orario. */
  date: string;
  sunrise: string;
  sunset: string;
};
