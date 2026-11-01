import { INPUT_LIMITS } from "./inputValidity";

export type WetsuitRecommendation =
  | "lycra"
  | "shorty_1_5mm"
  | "wetsuit_3_2mm"
  | "wetsuit_4_3mm"
  | "wetsuit_5_4mm_booties";

/**
 * Temperatura del mare come la mostra la scheda (°C interi), o null se manca o è
 * fuori da INPUT_LIMITS.seaTemperatureC (dato sbagliato del modello ⇒ "—").
 * Il consiglio muta si calcola su questo stesso valore, così il numero mostrato
 * e la muta non si contraddicono mai (25,6 °C si legge "26" ⇒ lycra).
 */
export function displayedWaterTemp(waterTempC: number | null | undefined): number | null {
  if (waterTempC === null || waterTempC === undefined || !Number.isFinite(waterTempC)) return null;
  const [min, max] = INPUT_LIMITS.seaTemperatureC;
  if (waterTempC < min || waterTempC > max) return null;
  return Math.round(waterTempC);
}

/**
 * Consiglio muta dalla temperatura del mare (fasce dell'autore, istruttore,
 * riviste il 01/11/2026 con le tabelle Rip Curl/O'Neill): ≥ 26 °C lycra,
 * 23–25 muta 1,5 mm, 20–22 muta 3/2, 15–19 muta 4/3, ≤ 14 muta 5/4 + calzari
 * (inverno sardo: media 13–14 °C a febbraio, minime ~12,5 °C).
 * Fasce sui gradi interi mostrati (v. displayedWaterTemp); null se il dato manca
 * o non è plausibile.
 */
export function wetsuitRecommendation(waterTempC: number | null | undefined): WetsuitRecommendation | null {
  const t = displayedWaterTemp(waterTempC);
  if (t === null) return null;
  if (t >= 26) return "lycra";
  if (t >= 23) return "shorty_1_5mm";
  if (t >= 20) return "wetsuit_3_2mm";
  if (t >= 15) return "wetsuit_4_3mm";
  return "wetsuit_5_4mm_booties";
}
