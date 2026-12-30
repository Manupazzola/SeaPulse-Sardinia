import type { MarineHourlyRecord } from "@/lib/forecast/types";
import { GRID_LATS, GRID_LNGS } from "@/lib/home/weatherGrid";
import { fillGaps, type WaveGrid } from "@/lib/home/waveLayer";
import { gridKey, pipelineTimes } from "./openDataWeather";

/**
 * Risultato di pipeline/marine.py: mare da Copernicus Marine (Mediterraneo,
 * ~4,6 km, ogni ora), per le celle del cron e la griglia della mappa.
 * Sostituisce Open-Meteo Marine.
 */
export type PipelineMarine = {
  t0: string;
  hours: number;
  /** Corsa ECMWF WAM usata ("YYYYMMDDHH") o errore se non ha risposto; assente nei file vecchi. */
  wam?: { run: string | null; error: string | null };
  /** Parti cadute in questo giro ("correnti", "temperatura", "wam", "mappa"): valori vuoti; assente nei file vecchi. */
  degraded?: string[];
  /** Dataset Copernicus che stanno per essere ritirati; assente nei file vecchi. */
  notices?: string[];
  points: Record<string, PipelineMarineSeries>;
};

/**
 * Serie di un punto. Le celle del cron e i punti di osservazione le hanno tutte;
 * i punti "grid:" (macchie della mappa) solo `waveHeightM` e `waveDirectionDeg`.
 */
export type PipelineMarineSeries = {
  waveHeightM: (number | null)[];
  waveDirectionDeg: (number | null)[];
  swellWaveHeightM: (number | null)[];
  swellWaveDirectionDeg: (number | null)[];
  swellWavePeriodS: (number | null)[];
  windWaveHeightM: (number | null)[];
  windWaveDirectionDeg: (number | null)[];
  currentKmh: (number | null)[];
  currentDirectionDeg: (number | null)[];
  seaTemperatureC: (number | null)[];
  /** ECMWF WAM (celle del cron per l'indice di accordo, punti di osservazione); assente nei file vecchi. */
  waveHeightWamM?: (number | null)[];
};

/** Serie di un punto come i record che il cron riceveva da Open-Meteo Marine. */
export function marineRecordsFromPipeline(result: PipelineMarine, key: string): MarineHourlyRecord[] {
  const p = result.points[key];
  if (!p) throw new Error(`Punto ${key} assente dal risultato della pipeline mare`);
  return pipelineTimes(result).map((time, i) => ({
    time,
    waveHeightM: p.waveHeightM[i],
    waveDirectionDeg: p.waveDirectionDeg[i],
    swellWaveHeightM: p.swellWaveHeightM[i],
    swellWaveDirectionDeg: p.swellWaveDirectionDeg[i],
    swellWavePeriodS: p.swellWavePeriodS[i],
    windWaveHeightM: p.windWaveHeightM[i],
    windWaveDirectionDeg: p.windWaveDirectionDeg[i],
    oceanCurrentVelocityKmh: p.currentKmh[i],
    oceanCurrentDirectionDeg: p.currentDirectionDeg[i],
    seaWaterTemperatureC: p.seaTemperatureC[i],
    ...(p.waveHeightWamM && { waveHeightWamM: p.waveHeightWamM[i] }),
  }));
}

/** Quante maglie (0,3° l'una) il mare "entra" nei punti vuoti: basta a coprire
 *  Sardegna e Corsica da costa a costa, e non di più. */
const WAVE_FILL_PASSES = 6;

/**
 * Griglia onde della mappa. I punti a terra (vuoti: il modello è solo mare)
 * si riempiono dai vicini per WAVE_FILL_PASSES maglie: sulla terra poi c'è la
 * maschera della costa. Oltre (l'interno dei continenti, o un mare che in
 * questo giro non è arrivato) restano NaN: la mappa lì non disegna niente,
 * invece di stirare fin lì un mare lontano.
 */
export function waveGridFromPipeline(result: PipelineMarine): WaveGrid {
  const rows = GRID_LATS.length;
  const cols = GRID_LNGS.length;
  const n = rows * cols;
  const times = pipelineTimes(result).map((t) => t.slice(0, 13));
  const heightM = times.map(() => new Float32Array(n).fill(NaN));
  const dirDeg = times.map(() => new Float32Array(n).fill(NaN));
  for (let i = 0; i < n; i++) {
    const p = result.points[gridKey(i)];
    if (!p) continue;
    times.forEach((_, t) => {
      const h = p.waveHeightM?.[t];
      const d = p.waveDirectionDeg?.[t];
      if (h != null && d != null) {
        heightM[t][i] = h;
        dirDeg[t][i] = d;
      }
    });
  }
  for (let t = 0; t < times.length; t++) fillGaps(heightM[t], dirDeg[t], rows, cols, WAVE_FILL_PASSES);
  return { lats: GRID_LATS, lngs: GRID_LNGS, times, heightM, dirDeg };
}
