"use client";

import { useEffect, useState } from "react";
import { createPublicClient } from "@/lib/supabase/publicClient";
import { FORECAST_HOURS, hourOffsetToTimestamp } from "./hourOffset";
import { sunTimes } from "@/lib/engine/sunTimes";
import { buildSurfThresholdSet, type ThresholdRow } from "@/lib/cron/thresholdLookup";
import { windSeaExposure } from "@/lib/engine/windSea";
import { swellCoverageOrNull } from "@/lib/engine/swellCoverage";
import { capRiskColor } from "@/lib/engine/spotLevelCap";
import { computeSurfHour, type SurfSpotConfig } from "@/lib/engine/computeSurfRisk";
import { validSurfInput, waveRiseTooFast } from "@/lib/engine/inputValidity";
import { findBestWindows, THRESHOLD_TOLERANCE, type HourlyColorSample } from "@/lib/engine/bestWindow";
import { summarizeWindows, type BestWindowSummary } from "./bestWindowSummary";
import { SURF_LEVELS, type ByLevel } from "./surfLevel";
import type { VariableWeight } from "@/types/engine";

const WINDOW_HOURS = FORECAST_HOURS;
/** Copre tutti i 7 giorni anche a ridosso di mezzanotte, con un giorno di margine. */
const SUN_FORECAST_DAYS = 9;

export type BestWindowState = {
  loading: boolean;
  error: string | null;
  /** Finestre per livello: le soglie cambiano, quindi anche le finestre. */
  windows: ByLevel<BestWindowSummary[]>;
};

const NO_WINDOWS: ByLevel<BestWindowSummary[]> = { principiante: [], praticante: [] };

/**
 * "Finestra migliore del giorno" (brief): scansiona i 7 giorni con tolleranza sulle
 * soglie (src/lib/engine/bestWindow.ts, THRESHOLD_TOLERANCE) per non far
 * spezzare un blocco buono da un valore di poco oltre soglia, poi scarta le
 * finestre completamente notturne e marca quelle parzialmente notturne.
 *
 * Le ore con dati mancanti sono escluse dai campioni invece di essere finte
 * verdi/gialle: buco nei campioni = buco nella continuità, la scansione la
 * tratta esattamente come farebbe con un rosso (spezza il blocco).
 */
export function useBestWindow(spotId: number | null): BestWindowState {
  const [state, setState] = useState<BestWindowState>({ loading: true, error: null, windows: NO_WINDOWS });

  useEffect(() => {
    if (spotId === null) return;
    let cancelled = false;
    const supabase = createPublicClient();

    const offsets: number[] = [];
    for (let h = 0; h <= WINDOW_HOURS; h++) offsets.push(h);
    const times = offsets.map((h) => hourOffsetToTimestamp(h));
    const startTime = times[0];
    const endTime = times[times.length - 1];

    (async () => {
      setState({ loading: true, error: null, windows: NO_WINDOWS });

      const spotRes = await supabase
        .from("spots")
        .select(
          "slug, lat, lng, bearing_deg, swell_window_min_deg, swell_window_max_deg, swell_window_wraps, bottom_type, has_asinara_shielding, swell_coverage, grid_cell_id, wave_grid_cell_id",
        )
        .eq("id", spotId)
        .single();
      if (cancelled) return;
      if (spotRes.error || spotRes.data.grid_cell_id === null) {
        setState({ loading: false, error: spotRes.error?.message ?? "Spot senza cella dati", windows: NO_WINDOWS });
        return;
      }
      const spot = spotRes.data;
      const gridCellId = spot.grid_cell_id as number;
      const waveCellId = spot.wave_grid_cell_id ?? gridCellId;

      const [windRes, marineRes, thresholdsRes, weightsRes] = await Promise.all([
        supabase
          .from("forecast_cache_wind")
          .select("forecast_time, wind_speed_10m_kt, wind_direction_10m_deg, is_missing")
          .eq("grid_cell_id", gridCellId)
          .gte("forecast_time", startTime)
          .lte("forecast_time", endTime),
        supabase
          .from("forecast_cache_marine")
          .select(
            "forecast_time, wave_height_cmems_m, swell_wave_height_m, swell_wave_direction_deg, swell_wave_period_s, wind_wave_height_m, is_missing",
          )
          .eq("grid_cell_id", waveCellId)
          .gte("forecast_time", startTime)
          .lte("forecast_time", endTime),
        supabase
          .from("thresholds")
          .select(
            "sport_id, level_code, variable_code, color, min_value, min_inclusive, max_value, max_inclusive, is_veto",
          )
          .eq("sport_id", "surf"),
        supabase.from("risk_weights").select("variable_code, weight").eq("sport_id", "surf"),
      ]);
      if (cancelled) return;

      const firstError =
        windRes.error?.message ??
        marineRes.error?.message ??
        thresholdsRes.error?.message ??
        weightsRes.error?.message ??
        null;
      if (firstError) {
        setState({ loading: false, error: firstError, windows: NO_WINDOWS });
        return;
      }

      const config: SurfSpotConfig = {
        bearingDeg: spot.bearing_deg,
        swellWindowMinDeg: spot.swell_window_min_deg,
        swellWindowMaxDeg: spot.swell_window_max_deg,
        swellWindowWraps: spot.swell_window_wraps,
        bottomType: spot.bottom_type,
        hasAsinaraShielding: spot.has_asinara_shielding,
        swellCoverage: swellCoverageOrNull(spot.swell_coverage),
        windSeaExposure: windSeaExposure(spot.slug),
      };
      const thresholdRows: ThresholdRow[] = (thresholdsRes.data ?? []).map((r) => ({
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
      const thresholdsByLevel = SURF_LEVELS.map((level) => buildSurfThresholdSet(thresholdRows, level));
      const weights: VariableWeight[] = (weightsRes.data ?? []).map((w) => ({
        variableCode: w.variable_code,
        weight: w.weight,
      }));

      const keyOf = (iso: string) => new Date(iso).getTime();
      const windByTime = new Map((windRes.data ?? []).map((r) => [keyOf(r.forecast_time), r]));
      const marineByTime = new Map((marineRes.data ?? []).map((r) => [keyOf(r.forecast_time), r]));

      const samplesByLevel: HourlyColorSample[][] = SURF_LEVELS.map(() => []);
      const waveHeightByHourOffset = new Map<number, number | null>();

      for (let i = 0; i < offsets.length; i++) {
        const hourOffset = offsets[i];
        const key = keyOf(times[i]);
        const w = windByTime.get(key);
        const m = marineByTime.get(key);

        // buco o valore assurdo = interrompe la continuità, non un colore finto
        if (!w || !m || w.is_missing || m.is_missing) continue;
        const prev = marineByTime.get(key - 3_600_000);
        const heights = (r: typeof m) => ({
          waveHeightM: r.wave_height_cmems_m,
          swellWaveHeightM: r.swell_wave_height_m,
          windWaveHeightM: r.wind_wave_height_m,
        });
        if (waveRiseTooFast(prev && heights(prev), heights(m))) continue;
        const input = validSurfInput({
          windSpeedKt: w.wind_speed_10m_kt,
          windDirectionDeg: w.wind_direction_10m_deg,
          swellWaveHeightM: m.swell_wave_height_m,
          swellWaveDirectionDeg: m.swell_wave_direction_deg,
          swellWavePeriodS: m.swell_wave_period_s,
          windWaveHeightM: m.wind_wave_height_m,
        });
        if (!input) continue;

        SURF_LEVELS.forEach((_, i) => {
          const result = computeSurfHour(config, input, thresholdsByLevel[i], weights, THRESHOLD_TOLERANCE);
          samplesByLevel[i].push({ hourOffset, color: capRiskColor(spot.slug, SURF_LEVELS[i], result.risk.color, {
              speedKt: input.windSpeedKt,
              directionDeg: input.windDirectionDeg,
            }) });
          // l'altezza derivata non dipende dal livello
          if (i === 0) waveHeightByHourOffset.set(hourOffset, result.derived.swellEffectiveHeightM);
        });
      }

      // calcolati qui (astronomia), non chiesti a un servizio esterno: una richiesta in meno per scheda aperta
      const sun = sunTimes(spot.lat, spot.lng, SUN_FORECAST_DAYS);
      const windows = Object.fromEntries(
        SURF_LEVELS.map((level, i) => [
          level,
          summarizeWindows(findBestWindows(samplesByLevel[i]), sun, waveHeightByHourOffset).filter(
            (w) => w.daylight !== "none",
          ),
        ]),
      ) as ByLevel<BestWindowSummary[]>;

      setState({ loading: false, error: null, windows });
    })();

    return () => {
      cancelled = true;
    };
  }, [spotId]);

  return spotId === null ? { loading: false, error: null, windows: NO_WINDOWS } : state;
}
