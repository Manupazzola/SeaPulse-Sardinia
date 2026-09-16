export type WetsuitRecommendation =
  | "lycra"
  | "shorty_1_5mm"
  | "wetsuit_3_2mm"
  | "wetsuit_4_3mm";

/**
 * Consiglio muta dalla temperatura acqua. Il brief non specifica una fascia sotto
 * i 10°C (temperatura di fatto mai raggiunta in Sardegna): sotto i 20°C si ricade
 * sulla muta 4/3mm per continuità, invece di lasciare un buco di copertura.
 */
export function wetsuitRecommendation(waterTempC: number): WetsuitRecommendation {
  if (waterTempC >= 26) return "lycra";
  if (waterTempC >= 23) return "shorty_1_5mm";
  if (waterTempC >= 20) return "wetsuit_3_2mm";
  return "wetsuit_4_3mm";
}
