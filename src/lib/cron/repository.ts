import "server-only";
import { swellCoverageOrNull } from "@/lib/engine/swellCoverage";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { ThresholdRow } from "./thresholdLookup";

type Client = SupabaseClient<Database>;

export type GridCellRow = { id: number; lat: number; lng: number };

export type SpotConfigRow = {
  id: number;
  slug: string;
  gridCellId: number;
  /** Cella da cui lo spot legge il mare: `wave_grid_cell_id` (0028) se c'è, altrimenti quella del vento. */
  waveGridCellId: number;
  bearingDeg: number;
  swellWindowMinDeg: number;
  swellWindowMaxDeg: number;
  swellWindowWraps: boolean;
  bottomType: string;
  hasAsinaraShielding: boolean;
  swellCoverage: number[] | null;
};

export type KayakZoneConfigRow = {
  id: number;
  slug: string;
  gridCellId: number;
  bearingDeg: number;
  hasAsinaraShielding: boolean;
};

export type SportLevelRow = { sportId: string; code: string };
export type WeightRow = { sportId: string; variableCode: string; weight: number };

export type MarineCacheInsert = Database["public"]["Tables"]["forecast_cache_marine"]["Insert"];
export type WindCacheInsert = Database["public"]["Tables"]["forecast_cache_wind"]["Insert"];
export type SpotDerivedInsert = Database["public"]["Tables"]["spot_forecast_derived"]["Insert"];
export type ForecastRiskInsert = Database["public"]["Tables"]["forecast_risk"]["Insert"];

/**
 * Tutto quello che l'orchestratore del cron (updateForecast.ts) usa per parlare
 * col DB — un'interfaccia piccola e mirata, non l'intero SupabaseClient, così
 * nei test si può passare un finto senza toccare i tipi di supabase-js.
 */
export type ForecastRepository = {
  fetchGridCells(): Promise<GridCellRow[]>;
  fetchSpots(): Promise<SpotConfigRow[]>;
  fetchKayakZones(): Promise<KayakZoneConfigRow[]>;
  fetchSportLevels(): Promise<SportLevelRow[]>;
  fetchThresholds(): Promise<ThresholdRow[]>;
  fetchWeights(): Promise<WeightRow[]>;
  upsertMarineCache(rows: MarineCacheInsert[]): Promise<void>;
  upsertWindCache(rows: WindCacheInsert[]): Promise<void>;
  upsertSpotDerived(rows: SpotDerivedInsert[]): Promise<void>;
  upsertForecastRisk(rows: ForecastRiskInsert[]): Promise<void>;
};

const BATCH_SIZE = 500;

async function upsertInBatches<T extends Record<string, unknown>>(
  client: Client,
  table: string,
  rows: T[],
  onConflict: string,
): Promise<void> {
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- il nome tabella è dinamico, il generic Database non lo stringe qui
    const { error } = await (client as any).from(table).upsert(batch, { onConflict });
    if (error) {
      throw new Error(`Upsert su ${table} fallito (batch ${i}-${i + batch.length}): ${error.message}`);
    }
  }
}

export function createSupabaseForecastRepository(client: Client): ForecastRepository {
  return {
    async fetchGridCells() {
      const { data, error } = await client.from("grid_cells").select("id, lat, lng");
      if (error) throw new Error(`fetchGridCells: ${error.message}`);
      return data;
    },

    async fetchSpots() {
      const { data, error } = await client
        .from("spots")
        .select(
          "id, slug, grid_cell_id, wave_grid_cell_id, bearing_deg, swell_window_min_deg, swell_window_max_deg, swell_window_wraps, bottom_type, has_asinara_shielding, swell_coverage",
        );
      if (error) throw new Error(`fetchSpots: ${error.message}`);
      return data
        .filter((r): r is typeof r & { grid_cell_id: number } => r.grid_cell_id !== null)
        .map((r) => ({
          id: r.id,
          slug: r.slug,
          gridCellId: r.grid_cell_id,
          waveGridCellId: r.wave_grid_cell_id ?? r.grid_cell_id,
          bearingDeg: r.bearing_deg,
          swellWindowMinDeg: r.swell_window_min_deg,
          swellWindowMaxDeg: r.swell_window_max_deg,
          swellWindowWraps: r.swell_window_wraps,
          bottomType: r.bottom_type,
          hasAsinaraShielding: r.has_asinara_shielding,
          swellCoverage: swellCoverageOrNull(r.swell_coverage),
        }));
    },

    async fetchKayakZones() {
      const { data, error } = await client
        .from("kayak_zones")
        .select("id, slug, grid_cell_id, bearing_deg, has_asinara_shielding");
      if (error) throw new Error(`fetchKayakZones: ${error.message}`);
      return data
        .filter((r): r is typeof r & { grid_cell_id: number } => r.grid_cell_id !== null)
        .map((r) => ({
          id: r.id,
          slug: r.slug,
          gridCellId: r.grid_cell_id,
          bearingDeg: r.bearing_deg,
          hasAsinaraShielding: r.has_asinara_shielding,
        }));
    },

    async fetchSportLevels() {
      const { data, error } = await client.from("sport_levels").select("sport_id, code");
      if (error) throw new Error(`fetchSportLevels: ${error.message}`);
      return data.map((r) => ({ sportId: r.sport_id, code: r.code }));
    },

    async fetchThresholds() {
      const { data, error } = await client
        .from("thresholds")
        .select(
          "sport_id, level_code, variable_code, color, min_value, min_inclusive, max_value, max_inclusive, is_veto",
        );
      if (error) throw new Error(`fetchThresholds: ${error.message}`);
      return data.map((r) => ({
        sportId: r.sport_id,
        levelCode: r.level_code,
        variableCode: r.variable_code,
        color: r.color,
        minValue: r.min_value,
        minInclusive: r.min_inclusive,
        maxValue: r.max_value,
        maxInclusive: r.max_inclusive,
        isVeto: r.is_veto,
      }));
    },

    async fetchWeights() {
      const { data, error } = await client.from("risk_weights").select("sport_id, variable_code, weight");
      if (error) throw new Error(`fetchWeights: ${error.message}`);
      return data.map((r) => ({ sportId: r.sport_id, variableCode: r.variable_code, weight: r.weight }));
    },

    async upsertMarineCache(rows) {
      await upsertInBatches(client, "forecast_cache_marine", rows, "grid_cell_id,forecast_time");
    },
    async upsertWindCache(rows) {
      await upsertInBatches(client, "forecast_cache_wind", rows, "grid_cell_id,forecast_time");
    },
    async upsertSpotDerived(rows) {
      await upsertInBatches(client, "spot_forecast_derived", rows, "spot_id,forecast_time");
    },
    async upsertForecastRisk(rows) {
      await upsertInBatches(client, "forecast_risk", rows, "location_id,sport_id,level_code,forecast_time");
    },
  };
}
