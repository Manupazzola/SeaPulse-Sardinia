import { classifyWind } from "./wind";

/**
 * Quota di mare di vento (wind_wave) che arriva a riva.
 *
 * Dal 22/12/2026 (decisione dell'autore) vale per TUTTI gli spot, con la stessa quota
 * iniziale: è un punto di partenza da tarare spot per spot sulle osservazioni del
 * diario, non la taratura finale (costante legata alla sicurezza).
 *
 * Origine di 0,25, PROVVISORIO, una sola taratura: Platamona Torretta, 24/10/2026
 * 12:20 locale, onda vista dall'autore ~0,5 m con maestrale ~300° 17 kt; rianalisi di
 * modello (non osservazioni): swell 0,36 m da 336° (fuori finestra), wind_wave 2,02 m
 * al largo ⇒ sqrt(0,072² + (f × 2,02)²) = 0,5 ⇒ f ≈ 0,25.
 */
export const DEFAULT_WIND_SEA_EXPOSURE = 0.25;

/** Quote diverse da quella di partenza, per spot (tarate sulle osservazioni). */
export const WIND_SEA_EXPOSURE_BY_SLUG: Readonly<Record<string, number>> = {
  "platamona-torretta": 0.25,
};

export function windSeaExposure(slug: string): number {
  return WIND_SEA_EXPOSURE_BY_SLUG[slug] ?? DEFAULT_WIND_SEA_EXPOSURE;
}

/** Spot con una quota tarata diversa da quella di partenza (per la pagina "Come calcoliamo"). */
export function windSeaOverrides(): [string, number][] {
  return Object.entries(WIND_SEA_EXPOSURE_BY_SLUG).filter(([, f]) => f !== DEFAULT_WIND_SEA_EXPOSURE);
}

/**
 * Mare di vento che entra nell'altezza dell'onda dello spot. Con vento offshore
 * (da terra) non arriva nulla: la costa lo ripara.
 */
export function windSeaAtSpot(
  windWaveHeightM: number,
  windDirectionDeg: number,
  bearingDeg: number,
  exposure: number,
): number {
  if (exposure <= 0) return 0;
  const { classification } = classifyWind(windDirectionDeg, bearingDeg);
  if (classification === "offshore") return 0;
  return windWaveHeightM * exposure;
}

/** Somma in energia (altezze indipendenti): sqrt(a² + b²). */
export function combineWaveHeights(swellM: number, windSeaM: number): number {
  return Math.sqrt(swellM * swellM + windSeaM * windSeaM);
}
