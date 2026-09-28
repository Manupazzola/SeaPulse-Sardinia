/**
 * Passo 3 della pipeline previsioni: dal risultato di pipeline/weather.py
 *  - aggiorna cache, derivati e semafori con il motore di sempre (runForecastUpdate),
 *    usando il meteo da dati aperti al posto di Open-Meteo;
 *  - salva la griglia della mappa (vento/nuvole/pioggia) nello storage Supabase,
 *    da dove la serve /api/grid/weather.
 * Il mare resta per ora su Open-Meteo (fase 2: Copernicus Marine).
 *
 * Uso locale: NODE_OPTIONS=--conditions=react-server npx tsx --env-file=.env.local scripts/forecast/run.mts weather.json
 */
import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseForecastRepository } from "../../src/lib/cron/repository";
import { runForecastUpdate } from "../../src/lib/cron/updateForecast";
import { weatherGridToWire } from "../../src/lib/home/weatherGrid";
import {
  cellKey,
  weatherGridFromPipeline,
  windRecordsFromPipeline,
  type PipelineWeather,
} from "../../src/lib/pipeline/openDataWeather";

const [input = "weather.json"] = process.argv.slice(2);
const result = JSON.parse(readFileSync(input, "utf8")) as PipelineWeather;
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// il cron chiede il meteo per lat/lng della cella: si risale alla cella dal database
const { data: cells, error } = await supabase.from("grid_cells").select("id, lat, lng");
if (error || !cells) throw new Error(`celle: ${error?.message}`);
const keyByPosition = new Map(cells.map((c) => [`${c.lat},${c.lng}`, cellKey(c.id)]));

const update = await runForecastUpdate(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- client non tipizzato con Database qui
  createSupabaseForecastRepository(supabase as any),
  {
    fetchWind: async ({ latitude, longitude }) => {
      const key = keyByPosition.get(`${latitude},${longitude}`);
      if (!key) throw new Error(`cella ${latitude},${longitude} assente dalla pipeline`);
      return windRecordsFromPipeline(result, key);
    },
  },
);
console.log("cron:", JSON.stringify(update));

await supabase.storage.createBucket("grids", { public: true }).catch(() => undefined);
const body = JSON.stringify(weatherGridToWire(weatherGridFromPipeline(result)));
const { error: uploadError } = await supabase.storage
  .from("grids")
  .upload("weather.json", body, { upsert: true, contentType: "application/json", cacheControl: "600" });
if (uploadError) throw new Error(`upload griglia: ${uploadError.message}`);
console.log(`griglia meteo salvata (${Math.round(body.length / 1024)} KB, corse ${JSON.stringify(result.runs)})`);

if (update.gridCellsFailed.length > 0) process.exit(1);
