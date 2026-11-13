"use client";

import { useEffect, useRef, useState } from "react";
import { createPublicClient } from "@/lib/supabase/publicClient";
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
 * Vento per la bussola: segue l'ora selezionata sullo slider HOME, come il
 * resto della scheda spot — prima mostrava sempre hourOffset 0 ("adesso")
 * indipendentemente dallo slider, scelta rivista perché leggeva come un bug
 * (il resto della scheda cambiava, la bussola no, segnalato dall'utente).
 */
export function useWindNow(spotId: number | null, hourOffset: number): WindNowState {
  const [state, setState] = useState<WindNowState>({ loading: true, error: null, data: null });
  // Spot dei dati attuali: cambiando solo l'ora si tengono quelli vecchi a
  // schermo finché arrivano i nuovi (niente "Carico…" e foto che lampeggia
  // a ogni tocco di − / +); cambiando spot invece si riparte da vuoto.
  const dataSpot = useRef<number | null>(null);

  useEffect(() => {
    if (spotId === null) return;
    let cancelled = false;
    const supabase = createPublicClient();
    const forecastTime = hourOffsetToTimestamp(hourOffset);

    (async () => {
      const sameSpot = dataSpot.current === spotId;
      setState((prev) => ({ loading: true, error: null, data: sameSpot ? prev.data : null }));
      dataSpot.current = spotId;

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
  }, [spotId, hourOffset]);

  return spotId === null ? { loading: false, error: null, data: null } : state;
}
