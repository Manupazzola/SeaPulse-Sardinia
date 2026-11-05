import type { WindHourlyRecord } from "@/lib/forecast/types";
import { SKY_LATS, SKY_LNGS, type WeatherGrid } from "@/lib/home/weatherGrid";
import { OBSERVATION_STATIONS, obsKey } from "@/lib/verification/stations";

export type WeatherSource = "icon2i" | "iconeu" | "ecmwf";

/**
 * Risultato di pipeline/weather.py: meteo da dati aperti (ICON-2I, ICON-EU,
 * ECMWF) ora per ora, per le celle del cron e per la griglia della mappa.
 * Sostituisce Open-Meteo per il meteo (vedi pipeline/weather.py per fonti e licenze).
 */
export type PipelineWeather = {
  /** Prima ora, "YYYY-MM-DDTHH:00" UTC. */
  t0: string;
  hours: number;
  /** Corsa usata per fonte ("YYYYMMDDHH"), null se la fonte è caduta in questo giro. */
  runs: Record<string, string | null>;
  /** Fonti cadute in questo giro (ripiego automatico); assente nei file vecchi. */
  degraded?: WeatherSource[];
  points: Record<string, PipelinePointSeries>;
};

export type PipelinePointSeries = {
  windKt: (number | null)[];
  windDirDeg: (number | null)[];
  cloudPct: (number | null)[];
  precipMm: (number | null)[];
  tempC: (number | null)[];
  weatherCode: (number | null)[];
  /** Vento di ogni modello (celle del cron per l'indice di accordo, punti di osservazione); assente nei file vecchi. */
  windByModel?: Record<WeatherSource, { windKt: (number | null)[]; windDirDeg: (number | null)[] }>;
};

export type PipelinePoint = { key: string; lat: number; lng: number };

export const cellKey = (id: number) => `cell:${id}`;
export const gridKey = (index: number) => `grid:${index}`;

/**
 * Punti da chiedere alla pipeline: le celle del cron + la griglia della mappa (stesso ordine di
 * weatherGrid) + i punti di osservazione per gli errori di previsione (src/lib/verification).
 */
export function pipelinePoints(cells: { id: number; lat: number; lng: number }[]): PipelinePoint[] {
  const grid: PipelinePoint[] = [];
  for (const lat of SKY_LATS) for (const lng of SKY_LNGS) grid.push({ key: gridKey(grid.length), lat, lng });
  const stations = OBSERVATION_STATIONS.map((s) => ({ key: obsKey(s.code), lat: s.lat, lng: s.lng }));
  return [...cells.map((c) => ({ key: cellKey(c.id), lat: c.lat, lng: c.lng })), ...grid, ...stations];
}

/** Ore della serie nel formato Open-Meteo ("YYYY-MM-DDTHH:MM", UTC senza Z), come le usa il cron. */
export function pipelineTimes(result: Pick<PipelineWeather, "t0" | "hours">): string[] {
  const start = Date.parse(`${result.t0}:00Z`);
  return Array.from({ length: result.hours }, (_, i) => new Date(start + i * 3_600_000).toISOString().slice(0, 16));
}

/** Serie di un punto come i record che il cron riceveva da Open-Meteo. */
export function windRecordsFromPipeline(result: PipelineWeather, key: string): WindHourlyRecord[] {
  const p = result.points[key];
  if (!p) throw new Error(`Punto ${key} assente dal risultato della pipeline`);
  return pipelineTimes(result).map((time, i) => ({
    time,
    windSpeed10mKt: p.windKt[i],
    windDirection10mDeg: p.windDirDeg[i],
    cloudCoverPct: p.cloudPct[i],
    precipitationMm: p.precipMm[i],
    // i dati aperti deterministici non danno una probabilità (Open-Meteo la ricavava dagli ensemble)
    precipitationProbabilityPct: null,
    airTemperature2mC: p.tempC[i],
    weatherCode: p.weatherCode[i],
    ...(p.windByModel && {
      windByModel: {
        icon2i: modelWindAt(p.windByModel.icon2i, i),
        iconeu: modelWindAt(p.windByModel.iconeu, i),
        ecmwf: modelWindAt(p.windByModel.ecmwf, i),
      },
    }),
  }));
}

function modelWindAt(s: { windKt: (number | null)[]; windDirDeg: (number | null)[] } | undefined, i: number) {
  return { speedKt: s?.windKt[i] ?? null, dirDeg: s?.windDirDeg[i] ?? null };
}

/** Griglia della mappa (livelli a macchie vento/nuvole/pioggia) dal risultato della pipeline. */
export function weatherGridFromPipeline(result: PipelineWeather): WeatherGrid {
  const n = SKY_LATS.length * SKY_LNGS.length;
  const times = pipelineTimes(result).map((t) => t.slice(0, 13));
  const layer = (pick: (p: PipelinePointSeries) => (number | null)[]) =>
    times.map((_, t) => {
      const row = new Float32Array(n);
      for (let i = 0; i < n; i++) row[i] = pick(result.points[gridKey(i)])[t] ?? 0;
      return row;
    });
  return {
    lats: SKY_LATS,
    lngs: SKY_LNGS,
    times,
    cloudPct: layer((p) => p.cloudPct),
    precipMm: layer((p) => p.precipMm),
    windKt: layer((p) => p.windKt),
    windDirDeg: layer((p) => p.windDirDeg),
  };
}
