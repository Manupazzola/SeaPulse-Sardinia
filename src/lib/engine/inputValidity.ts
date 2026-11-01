import type { SurfHourlyInput } from "./computeSurfRisk";
import type { KayakHourlyInput } from "./computeKayakRisk";

/**
 * Limiti di plausibilità degli ingressi del motore: fuori da qui il dato del
 * modello è sbagliato, non un mare estremo. Un valore fuori limite (o null, NaN,
 * Infinity) rende l'ora mancante ("—"), mai un colore (decisione dell'autore
 * 29/10/2026: "mai un dato falso spacciato per vero").
 *
 * Vento, altezza, periodo e temperatura del mare sono gli stessi di
 * HEALTH_LIMITS (controllo di fine giro in src/lib/pipeline/healthCheck.ts, un
 * test li tiene allineati); le altezze di swell e mare di vento usano quello
 * dell'onda totale. La corrente non ha un tetto: solo finita e non negativa.
 */
export const INPUT_LIMITS = {
  windKt: [0, 100],
  waveHeightM: [0, 15],
  periodS: [0, 25],
  directionDeg: [0, 360],
  currentKmh: [0, Infinity],
  /** Temperatura del mare: non entra nel semaforo, solo nel consiglio muta (wetsuit.ts). */
  seaTemperatureC: [5, 35],
} as const;

/**
 * Salita massima credibile di un'altezza d'onda in un'ora: anche in caso di
 * cataclisma il mare cresce di 1,5–2 m in un'ora (istruttore, 29/10/2026). Oltre,
 * l'ora è un errore del modello ⇒ mancante. Solo la salita: in calo il mare può
 * mollare in fretta, e un picco isolato si riconosce già dalla salita.
 */
export const MAX_WAVE_RISE_PER_HOUR_M = 2;

/** Le tre altezze d'onda di un'ora (null = dato assente, nessun confronto). */
export type WaveHeights = {
  waveHeightM: number | null | undefined;
  swellWaveHeightM: number | null | undefined;
  windWaveHeightM: number | null | undefined;
};

/**
 * true se una delle altezze sale di oltre MAX_WAVE_RISE_PER_HOUR_M rispetto
 * all'ora precedente così come arriva dal modello (non all'ultima ora valida:
 * se il mare cresce davvero e resta alto, le ore dopo tornano valide).
 */
export function waveRiseTooFast(previous: WaveHeights | undefined, current: WaveHeights): boolean {
  if (!previous) return false;
  return (["waveHeightM", "swellWaveHeightM", "windWaveHeightM"] as const).some((k) => {
    const a = previous[k];
    const b = current[k];
    return (
      typeof a === "number" &&
      typeof b === "number" &&
      Number.isFinite(a) &&
      Number.isFinite(b) &&
      b - a > MAX_WAVE_RISE_PER_HOUR_M
    );
  });
}

type Range = readonly [number, number];

function valid(value: number | null | undefined, [min, max]: Range): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

export type RawSurfHour = { [K in keyof SurfHourlyInput]: number | null | undefined };
export type RawKayakHour = { [K in keyof KayakHourlyInput]: number | null | undefined };

/** Ingresso surf pronto per il motore, o null se un valore manca o è assurdo. */
export function validSurfInput(raw: RawSurfHour): SurfHourlyInput | null {
  const L = INPUT_LIMITS;
  if (
    !valid(raw.windSpeedKt, L.windKt) ||
    !valid(raw.windDirectionDeg, L.directionDeg) ||
    !valid(raw.swellWaveHeightM, L.waveHeightM) ||
    !valid(raw.swellWaveDirectionDeg, L.directionDeg) ||
    !valid(raw.swellWavePeriodS, L.periodS) ||
    !valid(raw.windWaveHeightM, L.waveHeightM)
  ) {
    return null;
  }
  return {
    windSpeedKt: raw.windSpeedKt,
    windDirectionDeg: raw.windDirectionDeg,
    swellWaveHeightM: raw.swellWaveHeightM,
    swellWaveDirectionDeg: raw.swellWaveDirectionDeg,
    swellWavePeriodS: raw.swellWavePeriodS,
    windWaveHeightM: raw.windWaveHeightM,
  };
}

/** Ingresso kayak/SUP pronto per il motore, o null se un valore manca o è assurdo. */
export function validKayakInput(raw: RawKayakHour): KayakHourlyInput | null {
  const L = INPUT_LIMITS;
  if (
    !valid(raw.windSpeedKt, L.windKt) ||
    !valid(raw.windDirectionDeg, L.directionDeg) ||
    !valid(raw.waveHeightM, L.waveHeightM) ||
    !valid(raw.waveDirectionDeg, L.directionDeg) ||
    !valid(raw.oceanCurrentVelocityKmh, L.currentKmh)
  ) {
    return null;
  }
  return {
    windSpeedKt: raw.windSpeedKt,
    windDirectionDeg: raw.windDirectionDeg,
    waveHeightM: raw.waveHeightM,
    waveDirectionDeg: raw.waveDirectionDeg,
    oceanCurrentVelocityKmh: raw.oceanCurrentVelocityKmh,
  };
}
