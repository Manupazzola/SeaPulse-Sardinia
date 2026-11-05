import { OBSERVATION_STATIONS } from "./stations";

/**
 * Lettura del riepilogo forecast_error_summary() (migrazione 0025) per la scheda "Stazioni"
 * del diario admin. Solo presentazione: nessuna soglia di sicurezza qui.
 */

export type ErrorSummaryRow = {
  station_code: string;
  lead_bin: number;
  quantity: string;
  model: string;
  n: number;
  bias: number;
  mae: number;
};

export type Quantity = "wind_kt" | "wind_dir_deg" | "wave_m";

/** Fasce di anticipo come le raggruppa la funzione SQL ((lead_h − 1) / 24). */
export const LEAD_BINS = [
  { bin: 0, label: "1–24 h" },
  { bin: 1, label: "25–48 h" },
  { bin: 2, label: "49–72 h" },
] as const;

export const QUANTITIES: Record<"wind" | "wave", { quantity: Quantity; title: string; unit: string; digits: number; models: string[] }[]> = {
  wind: [
    { quantity: "wind_kt", title: "Velocità del vento", unit: "kt", digits: 1, models: ["combined", "icon2i", "iconeu", "ecmwf"] },
    { quantity: "wind_dir_deg", title: "Direzione del vento", unit: "°", digits: 0, models: ["combined", "icon2i", "iconeu", "ecmwf"] },
  ],
  wave: [{ quantity: "wave_m", title: "Altezza d'onda", unit: "m", digits: 2, models: ["cmems", "wam"] }],
};

export const MODEL_LABEL: Record<string, string> = {
  combined: "Usato dall'app",
  icon2i: "ICON-2I",
  iconeu: "ICON-EU",
  ecmwf: "ECMWF",
  cmems: "Copernicus",
  wam: "ECMWF WAM",
};

export type SummaryCell = { model: string; n: number; bias: number | null; mae: number | null };

/** Una riga per modello (nell'ordine dato); modello senza dati ⇒ n 0 e "—". */
export function summaryFor(rows: ErrorSummaryRow[], station: string, leadBin: number, quantity: Quantity, models: string[]): SummaryCell[] {
  return models.map((model) => {
    const r = rows.find((x) => x.station_code === station && x.lead_bin === leadBin && x.quantity === quantity && x.model === model);
    return r ? { model, n: Number(r.n), bias: r.bias, mae: r.mae } : { model, n: 0, bias: null, mae: null };
  });
}

/** Stazioni con almeno una riga, nell'ordine di OBSERVATION_STATIONS. */
export function stationsWithData(rows: ErrorSummaryRow[]) {
  const codes = new Set(rows.map((r) => r.station_code));
  return OBSERVATION_STATIONS.filter((s) => codes.has(s.code));
}
