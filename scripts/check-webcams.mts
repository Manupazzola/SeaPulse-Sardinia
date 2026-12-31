/**
 * Controllo a mano dei link di `data/webcams.json`: una richiesta per pagina, una alla volta,
 * con una pausa. Guarda SOLO il codice di risposta, mai il contenuto; non cambia né file né DB.
 *
 *   npx tsx scripts/check-webcams.mts
 *
 * Un 200 non garantisce che il video sia acceso: quello si guarda a occhio.
 */
import { readFileSync } from "fs";
import { parseWebcamData, WEBCAMS_JSON_PATH } from "../src/lib/webcams/webcamData";

const PAUSE_MS = 2_000;
const TIMEOUT_MS = 15_000;
const SLOW_MS = 5_000;

const { webcams } = parseWebcamData(JSON.parse(readFileSync(WEBCAMS_JSON_PATH, "utf8")));
const broken: string[] = [];
const unverifiable: string[] = [];
const slow: string[] = [];

for (const [i, cam] of webcams.entries()) {
  if (i > 0) await new Promise((r) => setTimeout(r, PAUSE_MS));
  const start = Date.now();
  try {
    const res = await fetch(cam.url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    await res.body?.cancel();
    const ms = Date.now() - start;
    console.log(`${res.status}  ${String(ms).padStart(5)} ms  ${cam.codice}`);
    if (res.status < 200 || res.status > 399) broken.push(`${cam.codice} (${res.status}) ${cam.url}`);
    else if (ms > SLOW_MS) slow.push(`${cam.codice} (${ms} ms)`);
  } catch (err) {
    // rete di chi controlla o sito irraggiungibile: da qui non si distingue
    const cause = (err as { cause?: { code?: string } }).cause?.code ?? (err as Error).name;
    console.log(`---  ${cause}  ${cam.codice}`);
    unverifiable.push(`${cam.codice} (${cause}) ${cam.url}`);
  }
}

const list = (title: string, rows: string[]) => console.log(`${title}: ${rows.length}${rows.map((r) => `\n  - ${r}`).join("")}`);
console.log("");
list("Rotti", broken);
list("Non verificabili da qui", unverifiable);
list("Lenti (oltre 5 s)", slow);
