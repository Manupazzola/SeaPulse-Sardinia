/**
 * Passo finale della pipeline previsioni: dai risultati di pipeline/weather.py
 * (meteo) e pipeline/marine.py (mare, Copernicus)
 *  - aggiorna cache, derivati e semafori con il motore di sempre (runForecastUpdate),
 *    al posto di Open-Meteo;
 *    Prima controlla i dati (checkPipelineHealth): se non sono validi non scrive NIENTE,
 *    così resta in linea l'ultimo giro buono;
 *  - salva le griglie della mappa (vento/nuvole/pioggia e onde) nello storage
 *    Supabase ("grids/weather.json", "grids/waves.json"), da dove le servono
 *    /api/grid/weather e /api/grid/waves.
 *
 * Uso locale: NODE_OPTIONS=--conditions=react-server npx tsx --env-file=.env.development.local scripts/forecast/run.mts weather.json marine.json
 */
import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { assertSafeTarget } from "../lib/supabaseTarget";
import { checkPipelineHealth } from "../../src/lib/pipeline/healthCheck";
import { retryingFetch } from "../../src/lib/pipeline/retry";
import { createSupabaseForecastRepository } from "../../src/lib/cron/repository";
import { runForecastUpdate } from "../../src/lib/cron/updateForecast";
import { weatherGridToWire } from "../../src/lib/home/weatherGrid";
import { waveGridToWire } from "../../src/lib/home/waveLayer";
import {
  marineRecordsFromPipeline,
  waveGridFromPipeline,
  type PipelineMarine,
} from "../../src/lib/pipeline/openDataMarine";
import {
  cellKey,
  weatherGridFromPipeline,
  windRecordsFromPipeline,
  type PipelineWeather,
} from "../../src/lib/pipeline/openDataWeather";

const [weatherPath = "weather.json", marinePath = "marine.json"] = process.argv.slice(2);
const result = JSON.parse(readFileSync(weatherPath, "utf8")) as PipelineWeather;
const marine = JSON.parse(readFileSync(marinePath, "utf8")) as PipelineMarine;
assertSafeTarget();
const { ok, problems } = checkPipelineHealth(result, marine, new Date());
if (!ok) throw new Error(`Dati non validi, non scrivo niente:\n- ${problems.join("\n- ")}`);
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: retryingFetch() },
});

// il cron chiede il meteo per lat/lng della cella: si risale alla cella dal database
const { data: cells, error } = await supabase.from("grid_cells").select("id, lat, lng");
if (error || !cells) throw new Error(`celle: ${error?.message}`);
const keyByPosition = new Map(cells.map((c) => [`${c.lat},${c.lng}`, cellKey(c.id)]));
function keyFor(lat: number, lng: number): string {
  const key = keyByPosition.get(`${lat},${lng}`);
  if (!key) throw new Error(`cella ${lat},${lng} assente dalla pipeline`);
  return key;
}

const update = await runForecastUpdate(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- client non tipizzato con Database qui
  createSupabaseForecastRepository(supabase as any),
  {
    fetchWind: async ({ latitude, longitude }) => windRecordsFromPipeline(result, keyFor(latitude, longitude)),
    fetchMarine: async ({ latitude, longitude }) => marineRecordsFromPipeline(marine, keyFor(latitude, longitude)),
  },
);
console.log("cron:", JSON.stringify(update));
// Celle non scritte: lo stato resta quello del giro prima, così i dati non sembrano aggiornati
// e la prossima chiamata dello stesso turno riprova (src/lib/pipeline/runSlot.ts).
if (update.gridCellsFailed.length > 0) {
  console.error(`${update.gridCellsFailed.length} celle non aggiornate: griglie e stato non pubblicati`);
  process.exit(1);
}

await supabase.storage.createBucket("grids", { public: true }).catch(() => undefined);
async function saveGrid(name: string, wire: unknown) {
  const body = JSON.stringify(wire);
  const { error } = await supabase.storage
    .from("grids")
    .upload(name, body, { upsert: true, contentType: "application/json", cacheControl: "600" });
  if (error) throw new Error(`upload ${name}: ${error.message}`);
  console.log(`griglia ${name} salvata (${Math.round(body.length / 1024)} KB)`);
}
await saveGrid("weather.json", weatherGridToWire(weatherGridFromPipeline(result)));
await saveGrid("waves.json", waveGridToWire(waveGridFromPipeline(marine)));
// stato dei modelli per l'interfaccia (avviso di ripiego): vedi src/lib/home/modelFallback.ts
// Per ultimo: la sua ora dice che il giro è finito bene (lo legge anche scripts/forecast/gate.mts).
// + corse usate e ora del giro: bollettino e "dati non aggiornati" (src/lib/home/dataFreshness.ts)
await saveGrid("status.json", {
  t0: weatherGridFromPipeline(result).times[0],
  degraded: result.degraded ?? [],
  runs: result.runs,
  generatedAt: new Date().toISOString(),
});
console.log(`corse meteo ${JSON.stringify(result.runs)}, mare da ${marine.t0}`);
