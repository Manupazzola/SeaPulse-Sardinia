"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { hourOffsetToTimestamp } from "./hourOffset";
import type { SurfLevel } from "./surfLevel";
import { classifyWind } from "@/lib/engine/wind";
import type { RiskColor } from "@/lib/supabase/enums";
import type { WindClassification } from "@/types/engine";

const STEP_HOURS = 3;
const WINDOW_HOURS = 72;
/** Sotto questa differenza (m) il trend resta "stabile": evita frecce che sballottano per rumore. */
const TREND_EPSILON_M = 0.03;

export type Trend = "crescita" | "calo" | "stabile" | null;

export type HourlyPoint = {
  hourOffset: number;
  forecastTime: string;
  color: RiskColor | null;
  waveHeightM: number | null;
  periodS: number | null;
  windSpeedKt: number | null;
  windClassification: WindClassification | null;
  isMissing: boolean;
  trend: Trend;
};

export type HourlySpotDetailState = {
  loading: boolean;
  error: string | null;
  points: HourlyPoint[];
};

function keyOf(iso: string): number {
  return new Date(iso).getTime();
}

/**
 * Dettaglio orario ogni 3h (brief: "dietro un tap, in vista separata"), 0-72h
 * fissi da adesso — indipendente dall'ora selezionata sullo slider HOME, è
 * la panoramica dell'intera finestra disponibile, non un dettaglio di un
 * singolo istante.
 */
export function useHourlySpotDetail(spotId: number | null, level: SurfLevel): HourlySpotDetailState {
  const [state, setState] = useState<HourlySpotDetailState>({ loading: true, error: null, points: [] });

  useEffect(() => {
    if (spotId === null) return;
    let cancelled = false;
    const supabase = createClient();

    const offsets: number[] = [];
    for (let h = 0; h <= WINDOW_HOURS; h += STEP_HOURS) offsets.push(h);
    const times = offsets.map((h) => hourOffsetToTimestamp(h));
    const startTime = times[0];
    const endTime = times[times.length - 1];

    (async () => {
      setState({ loading: true, error: null, points: [] });

      const spotRes = await supabase
        .from("spots")
        .select("bearing_deg, grid_cell_id")
        .eq("id", spotId)
        .single();
      if (cancelled) return;
      if (spotRes.error || spotRes.data.grid_cell_id === null) {
        setState({ loading: false, error: spotRes.error?.message ?? "Spot senza cella dati", points: [] });
        return;
      }
      const { bearing_deg: bearingDeg, grid_cell_id: gridCellId } = spotRes.data;

      const [windRes, marineRes, derivedRes, riskRes] = await Promise.all([
        supabase
          .from("forecast_cache_wind")
          .select("forecast_time, wind_speed_10m_kt, wind_direction_10m_deg, is_missing")
          .eq("grid_cell_id", gridCellId)
          .gte("forecast_time", startTime)
          .lte("forecast_time", endTime),
        supabase
          .from("forecast_cache_marine")
          .select("forecast_time, swell_wave_period_s, is_missing")
          .eq("grid_cell_id", gridCellId)
          .gte("forecast_time", startTime)
          .lte("forecast_time", endTime),
        supabase
          .from("spot_forecast_derived")
          .select("forecast_time, swell_effective_height_m, is_missing")
          .eq("spot_id", spotId)
          .gte("forecast_time", startTime)
          .lte("forecast_time", endTime),
        supabase
          .from("forecast_risk")
          .select("forecast_time, color, is_missing")
          .eq("spot_id", spotId)
          .eq("sport_id", "surf")
          .eq("level_code", level)
          .gte("forecast_time", startTime)
          .lte("forecast_time", endTime),
      ]);
      if (cancelled) return;

      const firstError =
        windRes.error?.message ??
        marineRes.error?.message ??
        derivedRes.error?.message ??
        riskRes.error?.message ??
        null;
      if (firstError) {
        setState({ loading: false, error: firstError, points: [] });
        return;
      }

      const windByTime = new Map((windRes.data ?? []).map((r) => [keyOf(r.forecast_time), r]));
      const marineByTime = new Map((marineRes.data ?? []).map((r) => [keyOf(r.forecast_time), r]));
      const derivedByTime = new Map((derivedRes.data ?? []).map((r) => [keyOf(r.forecast_time), r]));
      const riskByTime = new Map((riskRes.data ?? []).map((r) => [keyOf(r.forecast_time), r]));

      let previousHeight: number | null = null;
      const points: HourlyPoint[] = offsets.map((hourOffset, i) => {
        const forecastTime = times[i];
        const key = keyOf(forecastTime);
        const w = windByTime.get(key);
        const m = marineByTime.get(key);
        const d = derivedByTime.get(key);
        const r = riskByTime.get(key);

        const isMissing =
          (w?.is_missing ?? true) || (m?.is_missing ?? true) || (d?.is_missing ?? true) || (r?.is_missing ?? true);

        const waveHeightM = d?.swell_effective_height_m ?? null;
        const windDirectionDeg = w?.wind_direction_10m_deg ?? null;

        let trend: Trend = null;
        if (!isMissing && waveHeightM !== null && previousHeight !== null) {
          const diff = waveHeightM - previousHeight;
          trend = Math.abs(diff) < TREND_EPSILON_M ? "stabile" : diff > 0 ? "crescita" : "calo";
        }
        if (!isMissing && waveHeightM !== null) previousHeight = waveHeightM;

        return {
          hourOffset,
          forecastTime,
          color: isMissing ? null : ((r?.color as RiskColor | undefined) ?? null),
          waveHeightM: isMissing ? null : waveHeightM,
          periodS: isMissing ? null : (m?.swell_wave_period_s ?? null),
          windSpeedKt: isMissing ? null : (w?.wind_speed_10m_kt ?? null),
          windClassification:
            !isMissing && windDirectionDeg !== null ? classifyWind(windDirectionDeg, bearingDeg).classification : null,
          isMissing,
          trend,
        };
      });

      setState({ loading: false, error: null, points });
    })();

    return () => {
      cancelled = true;
    };
  }, [spotId, level]);

  return spotId === null ? { loading: false, error: null, points: [] } : state;
}
