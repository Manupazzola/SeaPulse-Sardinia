/**
 * Passo 1 della pipeline previsioni: scrive l'elenco dei punti per
 * pipeline/weather.py (celle del cron dal database + griglia della mappa + punti di
 * osservazione) e l'elenco delle stazioni per pipeline/observations.py.
 *
 * Uso locale: npx tsx --env-file=.env.development.local scripts/forecast/points.mts points.json stations.json
 */
import { writeFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { assertSafeTarget } from "../lib/supabaseTarget";
import { retryingFetch } from "../../src/lib/pipeline/retry";
import { pipelinePoints } from "../../src/lib/pipeline/openDataWeather";
import { OBSERVATION_STATIONS } from "../../src/lib/verification/stations";

const [out = "points.json", stationsOut = "stations.json"] = process.argv.slice(2);
assertSafeTarget();
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: retryingFetch() },
});

const { data, error } = await supabase.from("grid_cells").select("id, lat, lng");
if (error || !data) throw new Error(`celle: ${error?.message}`);
const points = pipelinePoints(data);
writeFileSync(out, JSON.stringify(points));
console.log(`${points.length} punti (${data.length} celle + griglia + ${OBSERVATION_STATIONS.length} stazioni) → ${out}`);
writeFileSync(stationsOut, JSON.stringify(OBSERVATION_STATIONS));
