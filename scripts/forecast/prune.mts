/**
 * Ultimo passo della pipeline previsioni: riassume in spot_daily_summary i giorni più
 * vecchi di 2 giorni interi (ora italiana), copia le loro ore di luce in
 * spot_hourly_history (ingressi e colori, migrazione 0033) e poi cancella le righe orarie
 * da forecast_risk, spot_forecast_derived, forecast_cache_wind, forecast_cache_marine.
 * Logica in src/lib/cron/dailySummary.ts e hourlyHistory.ts. Si cancella solo dopo che
 * riepilogo e storico sono salvati; ripetere il passo è innocuo (stesse righe, stessa chiave).
 *
 * Uso locale: npx tsx --env-file=.env.development.local scripts/forecast/prune.mts [--dry-run]
 */
import { createClient } from "@supabase/supabase-js";
import { assertSafeTarget } from "../lib/supabaseTarget";
import { retryingFetch } from "../../src/lib/pipeline/retry";
import {
  pruneCutoff,
  summarizeDays,
  type SummaryDerivedRow,
  type SummaryRiskRow,
  type SummarySpot,
  type SummaryWindRow,
} from "../../src/lib/cron/dailySummary";
import {
  buildHourlyHistory,
  type HistoryDerivedRow,
  type HistoryMarineRow,
  type HistoryRiskRow,
  type HistorySpot,
  type HistoryWindRow,
} from "../../src/lib/cron/hourlyHistory";

const dryRun = process.argv.includes("--dry-run");
assertSafeTarget();
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: retryingFetch() },
});

const cutoff = pruneCutoff().toISOString();
const PAGE = 1000; // limite predefinito di righe per risposta di PostgREST

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- client non tipizzato con Database qui
async function fetchAll<T>(table: string, columns: string, filter: (q: any) => any = (q) => q): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await filter(supabase.from(table).select(columns))
      .lt("forecast_time", cutoff)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data as T[]));
    if (data.length < PAGE) return out;
  }
}

const { data: spots, error } = await supabase.from("spots").select("id, lat, lng, grid_cell_id, wave_grid_cell_id");
if (error || !spots) throw new Error(`spots: ${error?.message}`);
const cellIds = [...new Set(spots.map((s) => s.grid_cell_id).filter((id): id is number => id !== null))];
const waveCellIds = [
  ...new Set(spots.map((s) => s.wave_grid_cell_id ?? s.grid_cell_id).filter((id): id is number => id !== null)),
];

const risk = await fetchAll<SummaryRiskRow & HistoryRiskRow>(
  "forecast_risk",
  "spot_id, level_code, forecast_time, color, is_missing, veto_reason",
  (q) => q.eq("sport_id", "surf").not("spot_id", "is", null),
);
const derived = await fetchAll<SummaryDerivedRow>(
  "spot_forecast_derived",
  "spot_id, forecast_time, swell_effective_height_m, is_missing",
);
const wind = await fetchAll<SummaryWindRow & HistoryWindRow>(
  "forecast_cache_wind",
  "grid_cell_id, forecast_time, wind_speed_10m_kt, wind_direction_10m_deg, is_missing",
  (q) => q.in("grid_cell_id", cellIds),
);
const marine = await fetchAll<HistoryMarineRow>(
  "forecast_cache_marine",
  "grid_cell_id, forecast_time, swell_wave_height_m, swell_wave_direction_deg, swell_wave_period_s, " +
    "wind_wave_height_m, wind_wave_direction_deg, wave_height_cmems_m, wave_height_wam_m, is_missing",
  (q) => q.in("grid_cell_id", waveCellIds),
);

const summaries = summarizeDays(spots as SummarySpot[], risk, derived, wind);
const history = buildHourlyHistory(spots as HistorySpot[], risk, derived as HistoryDerivedRow[], wind, marine);
const days = [...new Set(summaries.map((s) => s.day))].sort();
console.log(
  `taglio ${cutoff}: ${risk.length} righe di rischio surf, ${derived.length} derivati, ${wind.length} vento, ` +
    `${marine.length} mare → ${summaries.length} riepiloghi (${days[0] ?? "—"} … ${days.at(-1) ?? "—"}), ` +
    `${history.length} ore di luce nello storico`,
);
if (dryRun) {
  console.log(JSON.stringify(summaries.slice(0, 3), null, 2));
  console.log(JSON.stringify(history.slice(0, 2), null, 2));
  process.exit(0);
}

for (let i = 0; i < summaries.length; i += 500) {
  const { error } = await supabase
    .from("spot_daily_summary")
    .upsert(summaries.slice(i, i + 500), { onConflict: "spot_id,day" });
  if (error) throw new Error(`spot_daily_summary: ${error.message}`);
}

for (let i = 0; i < history.length; i += 500) {
  const { error } = await supabase
    .from("spot_hourly_history")
    .upsert(history.slice(i, i + 500), { onConflict: "spot_id,forecast_time" });
  if (error) throw new Error(`spot_hourly_history: ${error.message}`);
}

// solo ora che riepilogo e storico sono salvati
for (const table of ["forecast_risk", "spot_forecast_derived", "forecast_cache_wind", "forecast_cache_marine"]) {
  const { error, count } = await supabase.from(table).delete({ count: "exact" }).lt("forecast_time", cutoff);
  if (error) throw new Error(`pulizia ${table}: ${error.message}`);
  console.log(`${table}: ${count ?? 0} righe cancellate`);
}
