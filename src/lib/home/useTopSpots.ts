"use client";

import { useEffect, useState } from "react";
import { createPublicClient } from "@/lib/supabase/publicClient";
import { hourOffsetToTimestamp } from "./hourOffset";
import { SURF_LEVELS, type SurfLevel } from "./surfLevel";
import type { LevelColors } from "./favorites";
import { rankTopSpotsCombined, TOP_SPOTS_LOOKAHEAD_HOURS, type CombinedTopSpot } from "@/lib/engine/topSpots";
import type { RiskColor } from "@/lib/supabase/enums";

export type TopSpotEntry = CombinedTopSpot & { waveHeightM: number | null };

export type TopSpotsState = {
  loading: boolean;
  error: string | null;
  top: TopSpotEntry[] | null;
  /** Semafori di ogni spot all'ora scelta (per "I tuoi spot"); uno spot o un livello senza dati manca. */
  colorsNow: ReadonlyMap<number, Partial<LevelColors>> | null;
  /** Altezza dell'onda di ogni spot all'ora scelta. */
  waveNow: ReadonlyMap<number, number | null> | null;
};

/**
 * Classifica "Top spot" per l'ora scelta sullo slider: una sola lista per
 * tutti, col livello migliore di ogni spot (vedi rankTopSpotsCombined). Carica solo quando `enabled` (pannello aperto): sono
 * 7 ore × 2 livelli × tutti gli spot, inutile finché nessuno guarda.
 */
export function useTopSpots(hourOffset: number, enabled: boolean): TopSpotsState {
  const [state, setState] = useState<TopSpotsState & { key: number | null }>({
    loading: false,
    error: null,
    top: null,
    colorsNow: null,
    waveNow: null,
    key: null,
  });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const supabase = createPublicClient();
    const times = Array.from({ length: TOP_SPOTS_LOOKAHEAD_HOURS + 1 }, (_, i) =>
      new Date(hourOffsetToTimestamp(hourOffset + i)).getTime(),
    );
    const offsetOf = new Map(times.map((t, i) => [t, i]));

    (async () => {
      setState((s) => ({ ...s, loading: true, error: null }));
      // Una richiesta per ora: PostgREST taglia le risposte a 1000 righe senza dirlo, e
      // 7 ore × 2 livelli × 70+ spot le superano (classifica sbagliata in silenzio).
      const [waveRes, ...riskResults] = await Promise.all([
        supabase
          .from("spot_forecast_derived")
          .select("spot_id, swell_effective_height_m")
          .eq("forecast_time", hourOffsetToTimestamp(hourOffset)),
        ...times.map((_, i) =>
          supabase
            .from("forecast_risk")
            .select("spot_id, level_code, forecast_time, color, score")
            .eq("sport_id", "surf")
            .eq("is_missing", false)
            .not("spot_id", "is", null)
            .in("level_code", [...SURF_LEVELS])
            .eq("forecast_time", hourOffsetToTimestamp(hourOffset + i)),
        ),
      ]);
      if (cancelled) return;
      const error = riskResults.find((r) => r.error)?.error?.message ?? waveRes.error?.message ?? null;
      if (error) {
        setState({ loading: false, error, top: null, colorsNow: null, waveNow: null, key: hourOffset });
        return;
      }
      const riskRows = riskResults.flatMap((r) => r.data ?? []);

      const waveBySpot = new Map((waveRes.data ?? []).map((r) => [r.spot_id, r.swell_effective_height_m]));
      const rowsFor = (level: string) =>
        riskRows
          .filter((r) => r.level_code === level && r.spot_id !== null)
          .map((r) => ({
            spotId: r.spot_id as number,
            offset: offsetOf.get(new Date(r.forecast_time).getTime()) ?? -1,
            color: r.color as RiskColor,
            score: r.score,
          }))
          .filter((r) => r.offset >= 0);
      const [cautious, expert] = SURF_LEVELS;
      const top = rankTopSpotsCombined(rowsFor(cautious), rowsFor(expert)).map((t) => ({
        ...t,
        waveHeightM: waveBySpot.get(t.spotId) ?? null,
      }));
      // stesse righe della classifica, solo l'ora scelta: nessuna richiesta in più per i preferiti
      const colorsNow = new Map<number, Partial<LevelColors>>();
      for (const r of riskRows) {
        if (r.spot_id === null || new Date(r.forecast_time).getTime() !== times[0]) continue;
        const entry = colorsNow.get(r.spot_id) ?? {};
        entry[r.level_code as SurfLevel] = r.color as RiskColor;
        colorsNow.set(r.spot_id, entry);
      }
      setState({ loading: false, error: null, top, colorsNow, waveNow: waveBySpot, key: hourOffset });
    })();

    return () => {
      cancelled = true;
    };
  }, [hourOffset, enabled]);

  // dati di un'altra ora: meglio "carico" che una classifica sbagliata
  const fresh = state.key === hourOffset;
  return {
    loading: state.loading || !fresh,
    error: fresh ? state.error : null,
    top: fresh ? state.top : null,
    colorsNow: fresh ? state.colorsNow : null,
    waveNow: fresh ? state.waveNow : null,
  };
}
