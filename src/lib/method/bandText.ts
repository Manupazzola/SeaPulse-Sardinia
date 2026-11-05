import type { ThresholdBand } from "@/types/engine";

/**
 * Testi della pagina "Come calcoliamo": trasformano soglie e costanti del motore
 * in parole, senza ricopiare numeri a mano (le soglie arrivano dal DB, le altre
 * costanti da src/lib/engine/*).
 */

const numberFmt = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2, useGrouping: false });

/** 0,4 · 2,5 · 337,5 · 0,45 (al massimo due decimali). */
export function fmt(n: number): string {
  return numberFmt.format(n);
}

/** Fascia di una soglia in parole: "sotto 10 kt", "da 10 a 22 kt", "da 22 kt in su". */
export function bandRange(band: Pick<ThresholdBand, "minValue" | "minInclusive" | "maxValue" | "maxInclusive">, unit: string): string {
  const u = unit ? ` ${unit}` : "";
  const { minValue: lo, maxValue: hi } = band;
  if (lo === null && hi === null) return "qualsiasi valore";
  if (lo === null) return `${band.maxInclusive ? "fino a" : "sotto"} ${fmt(hi as number)}${u}`;
  if (hi === null) return band.minInclusive ? `da ${fmt(lo)}${u} in su` : `oltre ${fmt(lo)}${u}`;
  if (band.minInclusive && !band.maxInclusive) return `da ${fmt(lo)} a ${fmt(hi)}${u}`;
  return `${band.minInclusive ? "da" : "oltre"} ${fmt(lo)} ${band.maxInclusive ? "fino a" : "a meno di"} ${fmt(hi)}${u}`;
}

/** Bande in ordine crescente (quella senza minimo per prima). */
export function sortBands<T extends Pick<ThresholdBand, "minValue">>(bands: T[]): T[] {
  return [...bands].sort((a, b) => (a.minValue ?? -Infinity) - (b.minValue ?? -Infinity));
}

/**
 * true se ogni confine tra due bande sta nella banda più alta (minimo incluso,
 * massimo escluso): allora "da 10 a 22" basta e una nota lo dice una volta sola.
 */
export function boundariesGoUp(bands: Pick<ThresholdBand, "minValue" | "minInclusive" | "maxValue" | "maxInclusive">[]): boolean {
  return bands.every(
    (b) => (b.minValue === null || b.minInclusive) && (b.maxValue === null || !b.maxInclusive),
  );
}

const COMPASS_16 = [
  "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
] as const;

/** Punto cardinale più vicino (16 settori): 0 → N, 337,5 → NNW, 360 → N. */
export function compass(deg: number): string {
  const d = ((deg % 360) + 360) % 360;
  return COMPASS_16[Math.round(d / 22.5) % 16];
}

/** "20° (NNE)". */
export function directionText(deg: number): string {
  return `${fmt(((deg % 360) + 360) % 360)}° (${compass(deg)})`;
}

/** "315° (NW) → 345° (NNW)", in senso orario. */
export function sectorText(fromDeg: number, toDeg: number): string {
  return `${directionText(fromDeg)} → ${directionText(toDeg)}`;
}

/** Percentuale intera di un peso: 0,35 → "35%". */
export function percent(weight: number): string {
  return `${Math.round(weight * 100)}%`;
}
