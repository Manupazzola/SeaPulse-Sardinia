import { COVERAGE_POINTS } from "@/lib/engine/swellCoverage";

/**
 * Lettura di `COSE DA UMANO/SeaPulse_copertura/_copertura_spot.csv`: per ogni spot due
 * righe (variante mare_lungo e mare_vivo) con 72 fattori f000…f355. Qui si prende solo
 * "mare_lungo", quella che il motore usa per lo swell. Una riga vuota (spot non
 * calcolato) o con un valore strano non dà copertura: mai un fattore di ripiego.
 */
export const COVERAGE_CSV_PATH = "COSE DA UMANO/SeaPulse_copertura/_copertura_spot.csv";

export type CoverageCsv = { bySlug: Map<string, number[]>; skipped: string[] };

/** Una riga CSV in campi, con le virgolette doppie ("a, b" e "" per una virgoletta). */
function splitCsvLine(line: string): string[] {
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
  const variantAt = header.indexOf("variante");
  const factorAt = Array.from({ length: COVERAGE_POINTS }, (_, i) =>
    header.indexOf(`f${String(i * 5).padStart(3, "0")}`),
  );
  if (slugAt < 0 || variantAt < 0 || factorAt.some((i) => i < 0)) {
    throw new Error("CSV della copertura: intestazione inattesa (servono codice, variante, f000…f355)");
  }

  const bySlug = new Map<string, number[]>();
  const skipped: string[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    if (cells[variantAt] !== "mare_lungo") continue;
    const slug = cells[slugAt];
    const factors = factorAt.map((i) => (cells[i]?.trim() ? Number(cells[i]) : NaN));
    if (factors.every((f) => Number.isFinite(f) && f >= 0 && f <= 1)) bySlug.set(slug, factors);
    else skipped.push(slug);
  }
  return { bySlug, skipped };
}
