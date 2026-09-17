"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { hourOffsetToTimestamp } from "./hourOffset";

export type WindNowData = {
  lat: number;
  lng: number;
  windDirectionDeg: number | null;
  windSpeedKt: number | null;
  isMissing: boolean;
};

export type WindNowState = {
  loading: boolean;
  error: string | null;
  data: WindNowData | null;
};

/**
 * Vento "in tempo reale" per la bussola (brief): sempre l'ora corrente
 * (hourOffset 0), indipendente da quale ora è selezionata sullo slider HOME —
 * la bussola mostra "adesso", non l'ora che si sta esplorando altrove.
 */
export function useWindNow(spotId: number | null): WindNowState {
  const [state, setState] = useState<WindNowState>({ loading: true, error: null, data: null });

  useEffect(() => {
    if (spotId === null) return;
    let cancelled = false;
    const supabase = createClient();
    const forecastTime = hourOffsetToTimestamp(0);

    (async () => {
      setState({ loading: true, error: null, data: null });

      const spotRes = await supabase.from("spots").select("lat, lng, grid_cell_id").eq("id", spotId).single();
      if (cancelled) return;
      if (spotRes.error || spotRes.data.grid_cell_id === null) {
        setState({ loading: false, error: spotRes.error?.message ?? "Spot senza cella dati", data: null });
        return;
      }
      const { lat, lng, grid_cell_id: gridCellId } = spotRes.data;

      const windRes = await supabase
        .from("forecast_cache_wind")
        .select("wind_speed_10m_kt, wind_direction_10m_deg, is_missing")
        .eq("grid_cell_id", gridCellId)
        .eq("forecast_time", forecastTime)
        .maybeSingle();
      if (cancelled) return;
      if (windRes.error) {
        setState({ loading: false, error: windRes.error.message, data: null });
        return;
      }

      setState({
        loading: false,
        error: null,
        data: {
          lat,
          lng,
          windDirectionDeg: windRes.data?.wind_direction_10m_deg ?? null,
          windSpeedKt: windRes.data?.wind_speed_10m_kt ?? null,
          isMissing: windRes.data?.is_missing ?? true,
        },
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [spotId]);

  return spotId === null ? { loading: false, error: null, data: null } : state;
}
