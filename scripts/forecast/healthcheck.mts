/**
 * Controllo dei dati del giro (src/lib/pipeline/healthCheck.ts) e segnalazione a healthchecks.io.
 *
 *   healthcheck.mts prima  weather.json marine.json   PRIMA di scrivere sul DB. Dati non validi ⇒
 *                                                     /fail con i motivi e uscita 1: resta in
 *                                                     linea l'ultimo giro buono.
 *   healthcheck.mts dopo   weather.json marine.json   a giro finito: ping (dead man's switch, mail
 *                                                     se non arriva entro periodo + margine).
 *
 * Giro DEGRADATO (dati validi, ma manca un modello o una parte del mare):
 *  - con HEALTHCHECKS_DEGRADED_PING_URL (secondo controllo, facoltativo): lì va /fail, e il
 *    controllo principale riceve il suo ping;
 *  - senza: /fail va al controllo principale. La mail arriva lo stesso, ma finché resta rosso
 *    healthchecks.io non ne manda altre, nemmeno se i giri si fermano del tutto.
 * In ogni caso scrive `degraded=true|false` in GITHUB_OUTPUT: l'ultimo passo del workflow
 * rende rosso il giro.
 *
 * Senza HEALTHCHECKS_PING_URL (prove su dev) controlla e basta.
 */
import { appendFileSync, readFileSync } from "fs";
import { checkPipelineHealth } from "../../src/lib/pipeline/healthCheck";
import { planPings } from "../../src/lib/pipeline/healthPings";
import type { PipelineMarine } from "../../src/lib/pipeline/openDataMarine";
import type { PipelineWeather } from "../../src/lib/pipeline/openDataWeather";
import { retryingFetch } from "../../src/lib/pipeline/retry";

const [phase, weatherPath = "weather.json", marinePath = "marine.json"] = process.argv.slice(2);
if (phase !== "prima" && phase !== "dopo") throw new Error("Uso: healthcheck.mts prima|dopo weather.json marine.json");

const weather = JSON.parse(readFileSync(weatherPath, "utf8")) as PipelineWeather;
const marine = JSON.parse(readFileSync(marinePath, "utf8")) as PipelineMarine;
const health = checkPipelineHealth(weather, marine, new Date());

console.log(`controllo dati: ${!health.ok ? "FALLITO" : health.warnings.length > 0 ? "DEGRADATO" : "regolare"}`);
for (const p of health.problems) console.log(`::error::${p}`);
for (const w of health.warnings) console.log(`::warning::${w}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `degraded=${health.warnings.length > 0}\n`);

const main = process.env.HEALTHCHECKS_PING_URL || null;
if (!main && process.env.TARGET === "prod") {
  console.error("Manca HEALTHCHECKS_PING_URL (segreto GitHub): senza ping il controllo non può funzionare");
  process.exit(1);
}
const send = retryingFetch();
for (const ping of planPings(phase, health, { main, degraded: process.env.HEALTHCHECKS_DEGRADED_PING_URL || null })) {
  const res = await send(ping.url, { method: "POST", body: ping.body });
  if (!res.ok) throw new Error(`ping healthchecks.io: HTTP ${res.status}`);
  console.log(`segnalazione inviata: ${ping.what}`);
}
if (!health.ok) process.exit(1);
