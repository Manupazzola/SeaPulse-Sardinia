"use client";

import { useEffect, useState } from "react";
import { createPublicClient } from "@/lib/supabase/publicClient";
import { FORECAST_HOURS, hourOffsetToTimestamp } from "./hourOffset";
import { classifyWind } from "@/lib/engine/wind";
import { computeTrend, type Trend } from "./trend";
import { hasHail, isThunderstorm } from "@/lib/engine/thunderstorm";
import type { WindClassification } from "@/types/engine";

const STEP_HOURS = 1;
/** Il trend confronta con 3 ore prima, non con l'ora prima: ora per ora la
 *  differenza è quasi sempre sotto la soglia e le frecce sparirebbero. */
const TREND_LOOKBACK_HOURS = 3;
const WINDOW_HOURS = FORECAST_HOURS;

export type { Trend };

export type HourlyPoint = {
  hourOffset: number;
  forecastTime: string;
  waveHeightM: number | null;
  periodS: number | null;
  energyKj: number | null;
  windSpeedKt: number | null;
  windDirectionDeg: number | null;
  windClassification: WindClassification | null;
  isMissing: boolean;
  trend: Trend;
  /** Temporale (codice meteo 95-99) e, se sì, con grandine. Solo avviso: niente semafori qui. */
  thunder: boolean;
  hail: boolean;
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
 * Dettaglio ora per ora (brief: "dietro un tap, in vista separata"), 7 giorni
 * fissi da adesso — indipendente dall'ora selezionata sullo slider HOME, è
 * la panoramica dell'intera finestra disponibile, non un dettaglio di un
 * singolo istante.
 */
export function useHourlySpotDetail(spotId: number | null): HourlySpotDetailState {
  const [state, setState] = useState<HourlySpotDetailState>({ loading: true, error: null, points: [] });

  useEffect(() => {
    if (spotId === null) return;
    let cancelled = false;
    const supabase = createPublicClient();

    const offsets: number[] = [];
    for (let h = 0; h <= WINDOW_HOURS; h += STEP_HOURS) offsets.push(h);
    const times = offsets.map((h) => hourOffsetToTimestamp(h));
    const startTime = times[0];
    const endTime = times[times.length - 1];

    (async () => {
      setState({ loading: true, error: null, points: [] });

      const spotRes = await supabase
        .from("spots")
        .select("bearing_deg, grid_cell_id, wave_grid_cell_id")
        .eq("id", spotId)
        .single();
      if (cancelled) return;
      if (spotRes.error || spotRes.data.grid_cell_id === null) {
        setState({ loading: false, error: spotRes.error?.message ?? "Spot senza cella dati", points: [] });
        return;
      }
      const { bearing_deg: bearingDeg, grid_cell_id: gridCellId } = spotRes.data;
      const waveCellId = spotRes.data.wave_grid_cell_id ?? gridCellId;

      const [windRes, marineRes, derivedRes] = await Promise.all([
        supabase
          .from("forecast_cache_wind")
          .select("forecast_time, wind_speed_10m_kt, wind_direction_10m_deg, weather_code, is_missing")
          .eq("grid_cell_id", gridCellId)
          .gte("forecast_time", startTime)
          .lte("forecast_time", endTime),
        supabase
          .from("forecast_cache_marine")
          .select("forecast_time, swell_wave_period_s, is_missing")
          .eq("grid_cell_id", waveCellId)
          .gte("forecast_time", startTime)
          .lte("forecast_time", endTime),
        supabase
          .from("spot_forecast_derived")
          .select("forecast_time, swell_effective_height_m, energy_kj, is_missing")
          .eq("spot_id", spotId)
          .gte("forecast_time", startTime)
          .lte("forecast_time", endTime),
      ]);
      if (cancelled) return;

      const firstError =
        windRes.error?.message ??
        marineRes.error?.message ??
        derivedRes.error?.message ??
        null;
      if (firstError) {
        setState({ loading: false, error: firstError, points: [] });
        return;
      }

      const windByTime = new Map((windRes.data ?? []).map((r) => [keyOf(r.forecast_time), r]));
      const marineByTime = new Map((marineRes.data ?? []).map((r) => [keyOf(r.forecast_time), r]));
      const derivedByTime = new Map((derivedRes.data ?? []).map((r) => [keyOf(r.forecast_time), r]));

      const heights: (number | null)[] = [];
      const points: HourlyPoint[] = offsets.map((hourOffset, i) => {
        const forecastTime = times[i];
        const key = keyOf(forecastTime);
        const w = windByTime.get(key);
        const m = marineByTime.get(key);
        const d = derivedByTime.get(key);

        const isMissing = (w?.is_missing ?? true) || (m?.is_missing ?? true) || (d?.is_missing ?? true);

        const waveHeightM = isMissing ? null : (d?.swell_effective_height_m ?? null);
        const windDirectionDeg = w?.wind_direction_10m_deg ?? null;
        heights.push(waveHeightM);
        const trend: Trend = computeTrend(heights[i - TREND_LOOKBACK_HOURS] ?? null, waveHeightM);

        return {
          hourOffset,
          forecastTime,
          waveHeightM,
          periodS: isMissing ? null : (m?.swell_wave_period_s ?? null),
          energyKj: isMissing ? null : (d?.energy_kj ?? null),
          windSpeedKt: isMissing ? null : (w?.wind_speed_10m_kt ?? null),
          windDirectionDeg: isMissing ? null : windDirectionDeg,
          windClassification:
            !isMissing && windDirectionDeg !== null ? classifyWind(windDirectionDeg, bearingDeg).classification : null,
          isMissing,
          trend,
          thunder: isThunderstorm(w?.weather_code),
          hail: hasHail(w?.weather_code),
        };
      });

      setState({ loading: false, error: null, points });
    })();

    return () => {
      cancelled = true;
    };
  }, [spotId]);

  return spotId === null ? { loading: false, error: null, points: [] } : state;
}
