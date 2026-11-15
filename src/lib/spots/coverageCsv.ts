import { COVERAGE_POINTS } from "@/lib/engine/swellCoverage";

/**
 * Lettura di `COSE DA UMANO/SeaPulse_copertura/_copertura_spot.csv`: per ogni spot due
 * righe (variante mare_lungo e mare_vivo) con 72 fattori f000…f355. Qui si prende solo
 * "mare_lungo", quella che il motore usa per lo swell. Una riga vuota (spot non
 * calcolato) o con un valore strano non dà copertura: mai un fattore di ripiego.
 */
export const COVERAGE_CSV_PATH = "COSE DA UMANO/SeaPulse_copertura/_copertura_spot.csv";

/**
 * Seconda consegna (15/11/2026), solo per gli 8 spot delle schede completate: fattori "v2",
 * riferiti al punto dati dello spot (`dataPointCsv.ts`) e non al mare aperto. Una riga per
 * spot, senza colonna "variante", con il nodo a cui i fattori si riferiscono. Dove c'è,
 * sostituisce la riga del primo file.
 */
export const COVERAGE_V2_CSV_PATH =
  "COSE DA UMANO/Schede spot/SeaPulse_schede_complete_15nov/_copertura_spot_v2_nuovi.csv";

export type CoverageCsv = {
  bySlug: Map<string, number[]>;
  skipped: string[];
  /** Solo file v2: il nodo del modello d'onda a cui si riferiscono i fattori. */
  nodeBySlug: Map<string, { lat: number; lng: number }>;
};

/** Una riga CSV in campi, con le virgolette doppie ("a, b" e "" per una virgoletta). */
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      out.push(field);
      field = "";
    } else field += c;
  }
  out.push(field);
  return out;
}

export function parseCoverageCsv(text: string): CoverageCsv {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  const header = splitCsvLine(lines[0] ?? "");
  const slugAt = header.indexOf("codice");
  // -1 nel file v2: una riga sola per spot, tutte buone
  const variantAt = header.indexOf("variante");
  const nodeLatAt = header.indexOf("nodo_lat");
  const nodeLngAt = header.indexOf("nodo_lon");
  const factorAt = Array.from({ length: COVERAGE_POINTS }, (_, i) =>
    header.indexOf(`f${String(i * 5).padStart(3, "0")}`),
  );
  if (slugAt < 0 || factorAt.some((i) => i < 0)) {
    throw new Error("CSV della copertura: intestazione inattesa (servono codice e f000…f355)");
  }

  const bySlug = new Map<string, number[]>();
  const skipped: string[] = [];
  const nodeBySlug = new Map<string, { lat: number; lng: number }>();
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    if (variantAt >= 0 && cells[variantAt] !== "mare_lungo") continue;
    const slug = cells[slugAt];
    const factors = factorAt.map((i) => (cells[i]?.trim() ? Number(cells[i]) : NaN));
    if (!factors.every((f) => Number.isFinite(f) && f >= 0 && f <= 1)) {
      skipped.push(slug);
      continue;
    }
    bySlug.set(slug, factors);
    const node = { lat: Number(cells[nodeLatAt]), lng: Number(cells[nodeLngAt]) };
    if (nodeLatAt >= 0 && nodeLngAt >= 0 && Number.isFinite(node.lat) && Number.isFinite(node.lng)) {
      nodeBySlug.set(slug, node);
    }
  }
  return { bySlug, skipped, nodeBySlug };
}
