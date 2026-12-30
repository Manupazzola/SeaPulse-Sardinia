/**
 * Errori di previsione contro osservazioni vere (S5 calibrazione automatica, 05/11/2026).
 * Passo extra della pipeline, dopo il motore: se fallisce il giro resta valido.
 *  1. salva nello storage privato "verification" la previsione di QUESTO giro sui punti di
 *     osservazione (aeroporti, boa), fino a 72 h avanti;
 *  2. rilegge i file dei giri degli ultimi giorni e li confronta con le osservazioni delle
 *     ultime 72 h (pipeline/observations.py);
 *  3. salva solo gli errori (previsto − osservato, per modello) in forecast_errors (0025).
 *     Ripetere è innocuo: stessa chiave (stazione, ora, giro).
 * Logica in src/lib/verification/forecastErrors.ts.
 *
 * Uso locale: npx tsx --env-file=.env.development.local scripts/forecast/verify.mts weather.json marine.json observations.json [--dry-run]
 * Solo per prova: --issued-at=<ISO> finge un giro fatto prima (per avere subito ore osservate);
 * con --dry-run non scrive nulla, né file né righe.
 */
import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { assertSafeTarget } from "../lib/supabaseTarget";
import { retryingFetch } from "../../src/lib/pipeline/retry";
import type { PipelineMarine } from "../../src/lib/pipeline/openDataMarine";
import type { PipelineWeather } from "../../src/lib/pipeline/openDataWeather";
import {
  forecastErrors,
  forecastFileName,
  hourlyObservations,
  issuedAtFromFileName,
  KEEP_FORECAST_DAYS,
  stationForecast,
  type ForecastErrorRow,
  type RawObservations,
  type StationForecastFile,
} from "../../src/lib/verification/forecastErrors";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const dryRun = process.argv.includes("--dry-run");
const issuedAtArg = process.argv.find((a) => a.startsWith("--issued-at="))?.slice("--issued-at=".length);
const [weatherPath = "weather.json", marinePath = "marine.json", obsPath = "observations.json"] = args;
const weather = JSON.parse(readFileSync(weatherPath, "utf8")) as PipelineWeather;
const marine = JSON.parse(readFileSync(marinePath, "utf8")) as PipelineMarine;
const raw = JSON.parse(readFileSync(obsPath, "utf8")) as RawObservations & { errors?: Record<string, string> };

assertSafeTarget();
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: retryingFetch() },
});
const BUCKET = "verification";
const bucket = () => supabase.storage.from(BUCKET);

for (const [source, message] of Object.entries(raw.errors ?? {})) {
  console.log(`::warning::osservazioni ${source} assenti in questo giro: ${message}`);
}

// 1. previsione di questo giro
const current = stationForecast(weather, marine, issuedAtArg ? new Date(issuedAtArg) : new Date());
const name = forecastFileName(current.issuedAt);
if (!dryRun) {
  // privato: sono dati interni, non servono al sito
  await supabase.storage.createBucket(BUCKET, { public: false }).catch(() => undefined);
  const { error } = await bucket().upload(name, JSON.stringify(current), { upsert: true, contentType: "application/json" });
  if (error) throw new Error(`upload ${name}: ${error.message}`);
}
console.log(`previsione del giro ${current.issuedAt}: ${Object.keys(current.stations).join(", ") || "nessuna stazione"} → ${name}`);

// 2. giri degli ultimi giorni
const { data: listed, error: listError } = await bucket().list("forecasts", { limit: 1000 });
if (listError && !dryRun) throw new Error(`elenco ${BUCKET}: ${listError.message}`);
const oldest = Date.now() - KEEP_FORECAST_DAYS * 86_400_000;
const files: StationForecastFile[] = [current];
const stale: string[] = [];
for (const f of listed ?? []) {
  const path = `forecasts/${f.name}`;
  const issued = issuedAtFromFileName(path);
  if (issued === null || path === name) continue;
  if (issued < oldest) {
    stale.push(path);
    continue;
  }
  const { data, error } = await bucket().download(path);
  if (error || !data) throw new Error(`lettura ${path}: ${error?.message}`);
  files.push(JSON.parse(await data.text()) as StationForecastFile);
}

// 3. errori
const observations = hourlyObservations(raw);
const rows: ForecastErrorRow[] = files.flatMap((f) => forecastErrors(f, observations));
const observedHours = [...observations.values()].reduce((n, m) => n + m.size, 0);
console.log(`${files.length} giri, ${observedHours} ore osservate → ${rows.length} righe di errore`);
for (const code of new Set(rows.map((r) => r.station_code))) {
  const mine = rows.filter((r) => r.station_code === code);
  const mae = (pick: (r: ForecastErrorRow) => number | null) => {
    const v = mine.map(pick).filter((x): x is number => x !== null);
    return v.length ? (v.reduce((a, b) => a + Math.abs(b), 0) / v.length).toFixed(2) : "—";
  };
  console.log(
    `  ${code}: ${mine.length} righe | errore assoluto medio vento ${mae((r) => r.err_wind_kt)} kt, ` +
      `onde Copernicus ${mae((r) => r.err_wave_cmems_m)} m, WAM ${mae((r) => r.err_wave_wam_m)} m`,
  );
}
if (dryRun) {
  console.log(JSON.stringify(rows.slice(0, 2), null, 2));
  process.exit(0);
}

for (let i = 0; i < rows.length; i += 500) {
  const { error } = await supabase
    .from("forecast_errors")
    .upsert(rows.slice(i, i + 500), { onConflict: "station_code,valid_time,issued_at" });
  if (error) throw new Error(`forecast_errors: ${error.message}`);
}
if (stale.length > 0) {
  const { error } = await bucket().remove(stale);
  if (error) throw new Error(`pulizia ${BUCKET}: ${error.message}`);
}
console.log(`salvate ${rows.length} righe; cancellati ${stale.length} file di previsione più vecchi di ${KEEP_FORECAST_DAYS} giorni`);
