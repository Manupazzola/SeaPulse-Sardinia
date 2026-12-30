/**
 * Primo passo della pipeline previsioni: c'è già un giro buono per questo turno?
 * Scrive `run=true|false` in GITHUB_OUTPUT. Regole in src/lib/pipeline/runSlot.ts.
 * Gira con il solo Node (niente `npm ci`): una chiamata di troppo costa pochi secondi.
 * Stato non leggibile ⇒ si lavora: meglio un giro in più che dati vecchi.
 *
 * Uso: NEXT_PUBLIC_SUPABASE_URL=… node scripts/forecast/gate.mts
 */
import { appendFileSync } from "node:fs";
import { currentSlotStart, shouldRun } from "../../src/lib/pipeline/runSlot.ts";

const now = Date.now();
let generatedAt: string | null = null;
try {
  // `?t=`: lo stato è servito con 10 minuti di cache, qui serve quello vero
  const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/grids/status.json?t=${now}`;
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  generatedAt = ((await res.json()) as { generatedAt?: string }).generatedAt ?? null;
} catch (err) {
  console.log(`::warning::stato dell'ultimo giro non leggibile (${String(err)}): si lavora comunque`);
}
const run = shouldRun(generatedAt, now);
console.log(
  `turno dalle ${new Date(currentSlotStart(now)).toISOString()}, ultimo giro buono ${generatedAt ?? "ignoto"}: ` +
    (run ? "si lavora" : "turno già coperto, si salta"),
);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `run=${run}\n`);
