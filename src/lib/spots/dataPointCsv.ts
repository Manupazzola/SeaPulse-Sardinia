import { splitCsvLine } from "./coverageCsv";

/**
 * Lettura di `_punti_dati_onda_nuovi.csv` (autore, 15/11/2026): per ogni spot il nodo del
 * modello d'onda da usare. Di solito è quello che la cella a 0,1° trova già da sola
 * ("cambia_nodo: no"); dove quel nodo sta dall'altra parte di una punta ("sì") lo spot
 * prende i dati nel nodo indicato. Qui escono solo gli spot che cambiano nodo: per gli
 * altri resta la cella a 0,1° (`gridCellFor`), condivisa con gli spot vicini.
 *
 * Il nodo diventa una riga di `grid_cells` con le sue coordinate esatte (il punto di mare
 * più vicino a un nodo è il nodo stesso) e lo spot la usa solo per il MARE
 * (`spots.wave_grid_cell_id`, migrazione 0028). Il vento resta sulla cella a 0,1° dello
 * spot: il nodo può stare lontano (Li Putzi: 17 km; decisione dell'autore, 15/11/2026).
 * Una riga strana ferma tutto: mai un punto di ripiego.
 */
export const DATA_POINT_CSV_PATH =
  "COSE DA UMANO/Schede spot/SeaPulse_schede_complete_15nov/_punti_dati_onda_nuovi.csv";

export type DataPoint = { lat: number; lng: number };

/** Stesso rettangolo delle schede (`spotSheet.ts`), più largo: un nodo sta al largo dello spot. */
const BOX = { latMin: 38.5, latMax: 41.7, lngMin: 7.7, lngMax: 10.2 };

export function parseDataPointCsv(text: string): Map<string, DataPoint> {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  const header = splitCsvLine(lines[0] ?? "");
  const at = (name: string) => header.indexOf(name);
  const [slugAt, latAt, lngAt, changeAt] = [at("codice"), at("nodo_da_usare_lat"), at("nodo_da_usare_lon"), at("cambia_nodo")];
  if (slugAt < 0 || latAt < 0 || lngAt < 0 || changeAt < 0) {
    throw new Error("CSV dei punti dati: intestazione inattesa (servono codice, nodo_da_usare_lat, nodo_da_usare_lon, cambia_nodo)");
  }

  const bySlug = new Map<string, DataPoint>();
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const slug = cells[slugAt];
    const change = cells[changeAt]?.trim().toLowerCase();
    if (change === "no") continue;
    if (change !== "sì" && change !== "si") throw new Error(`CSV dei punti dati, ${slug}: "cambia_nodo" deve essere sì o no`);
    const lat = cells[latAt]?.trim() ? Number(cells[latAt]) : NaN;
    const lng = cells[lngAt]?.trim() ? Number(cells[lngAt]) : NaN;
    const inBox = lat >= BOX.latMin && lat <= BOX.latMax && lng >= BOX.lngMin && lng <= BOX.lngMax;
    if (!inBox) throw new Error(`CSV dei punti dati, ${slug}: nodo non valido (${cells[latAt]}, ${cells[lngAt]})`);
    bySlug.set(slug, { lat, lng });
  }
  return bySlug;
}
