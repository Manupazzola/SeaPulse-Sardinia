/**
 * Ultimo passo della pipeline previsioni: dead man's switch su healthchecks.io.
 * Controlla i dati del giro (src/lib/pipeline/healthCheck.ts) e solo se sono
 * buoni fa il ping a HEALTHCHECKS_PING_URL. Se non sono buoni manda /fail con
 * i motivi ed esce con errore. Se il ping non arriva entro il periodo + margine
 * impostati su healthchecks.io, parte la mail.
 *
 * Uso: HEALTHCHECKS_PING_URL=… npx tsx scripts/forecast/healthcheck.mts weather.json marine.json
 */
import { readFileSync } from "fs";
import { checkPipelineHealth } from "../../src/lib/pipeline/healthCheck";
import type { PipelineMarine } from "../../src/lib/pipeline/openDataMarine";
import type { PipelineWeather } from "../../src/lib/pipeline/openDataWeather";

const [weatherPath = "weather.json", marinePath = "marine.json"] = process.argv.slice(2);
const pingUrl = process.env.HEALTHCHECKS_PING_URL;
if (!pingUrl) {
  console.error("Manca HEALTHCHECKS_PING_URL (segreto GitHub): senza ping il controllo non può funzionare");
  process.exit(1);
}

async function ping(suffix: string, body?: string) {
  const res = await fetch(pingUrl + suffix, { method: "POST", body, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`ping healthchecks.io: HTTP ${res.status}`);
}

const weather = JSON.parse(readFileSync(weatherPath, "utf8")) as PipelineWeather;
const marine = JSON.parse(readFileSync(marinePath, "utf8")) as PipelineMarine;
const { ok, problems, warnings } = checkPipelineHealth(weather, marine, new Date());

// ripiego attivo: dati validi, ma l'autore deve vederlo nel log del giro (e nell'interfaccia)
for (const w of warnings) console.log(`::warning::${w}`);

if (ok) {
  await ping("", ["dati validi", ...warnings].join("\n"));
  console.log("controllo dati ok: ping inviato");
} else {
  console.error("controllo dati FALLITO:\n- " + problems.join("\n- "));
  await ping("/fail", problems.join("\n")).catch((e) => console.error(String(e)));
  process.exit(1);
}
