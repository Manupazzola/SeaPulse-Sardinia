"use client";

import { useEffect, useState } from "react";
import { createPublicClient } from "@/lib/supabase/publicClient";
import type { HourRisk, SpotHours } from "@/lib/engine/topSpots";
import type { RiskColor } from "@/lib/supabase/enums";
import { loadDriveTable, type DriveTable } from "./driveTimes";
import { SURF_LEVELS, type SurfLevel } from "./surfLevel";

const HOUR = 3_600_000;
/** Da adesso alla sera di domani: 24 ore di "momento migliore" più il viaggio e il piano per l'alba. */
export const TOP_SPOTS_HOURS = 36;
/**
 * PostgREST taglia le risposte a 1000 righe senza dirlo: ore per richiesta scelte per starci
 * (6 ore × 2 livelli × 83 spot; 12 ore × 83 spot), e se una risposta è piena è un errore, mai
 * una classifica sbagliata in silenzio.
 */
const MAX_ROWS = 1000;
const RISK_CHUNK_HOURS = 6;
const WAVE_CHUNK_HOURS = 12;

export type SpotHoursState = {
  loading: boolean;
  error: string | null;
  bySpot: ReadonlyMap<number, SpotHours> | null;
};

type RiskRow = { spot_id: number | null; level_code: string; forecast_time: string; color: string; score: number };
type WaveRow = { spot_id: number; forecast_time: string; swell_effective_height_m: number | null };

/** Righe del DB → ore per spot. Ciò che manca resta null. */
export function buildSpotHours(risk: readonly RiskRow[], waves: readonly WaveRow[]): Map<number, Map<number, HourRisk>> {
  const bySpot = new Map<number, Map<number, HourRisk>>();
  const hourOf = (spotId: number, time: string): HourRisk => {
    const hours = bySpot.get(spotId) ?? new Map<number, HourRisk>();
    bySpot.set(spotId, hours);
    const ms = Date.parse(time);
    const hour = hours.get(ms) ?? {
      colors: { principiante: null, praticante: null },
      scores: { principiante: null, praticante: null },
      waveHeightM: null,
    };
    hours.set(ms, hour);
    return hour;
  };
  for (const r of risk) {
    if (r.spot_id === null) continue;
    const hour = hourOf(r.spot_id, r.forecast_time);
    hour.colors[r.level_code as SurfLevel] = r.color as RiskColor;
    hour.scores[r.level_code as SurfLevel] = r.score;
  }
  for (const w of waves) hourOf(w.spot_id, w.forecast_time).waveHeightM = w.swell_effective_height_m;
  return bySpot;
}

/**
 * Semafori e onda di tutti gli spot per le prossime TOP_SPOTS_HOURS ore da `startMs` (inizio
 * di un'ora). Carica solo a pannello aperto. Client pubblico: gli archiviati non arrivano.
 */
export function useSpotHours(startMs: number | null): SpotHoursState {
  const [state, setState] = useState<SpotHoursState & { key: number | null }>({
    loading: false,
    error: null,
    bySpot: null,
    key: null,
  });

  useEffect(() => {
    if (startMs === null) return;
    let cancelled = false;
    const supabase = createPublicClient();
    const chunks = (hours: number) =>
      Array.from({ length: Math.ceil(TOP_SPOTS_HOURS / hours) }, (_, i) => [
        new Date(startMs + i * hours * HOUR).toISOString(),
        new Date(startMs + (i + 1) * hours * HOUR).toISOString(),
      ]);

    (async () => {
      const [risk, waves] = await Promise.all([
        Promise.all(
          chunks(RISK_CHUNK_HOURS).map(([from, to]) =>
            supabase
              .from("forecast_risk")
              .select("spot_id, level_code, forecast_time, color, score")
              .eq("sport_id", "surf")
              .eq("is_missing", false)
              .not("spot_id", "is", null)
              .in("level_code", [...SURF_LEVELS])
              .gte("forecast_time", from)
              .lt("forecast_time", to),
          ),
        ),
        Promise.all(
          chunks(WAVE_CHUNK_HOURS).map(([from, to]) =>
            supabase
              .from("spot_forecast_derived")
              .select("spot_id, forecast_time, swell_effective_height_m")
              .gte("forecast_time", from)
              .lt("forecast_time", to),
          ),
        ),
      ]);
      if (cancelled) return;
      const all = [...risk, ...waves];
      const error =
        all.find((r) => r.error)?.error?.message ??
        (all.some((r) => (r.data?.length ?? 0) >= MAX_ROWS) ? "Risposta tagliata a 1000 righe" : null);
      setState({
        loading: false,
        error,
        bySpot: error ? null : buildSpotHours(risk.flatMap((r) => r.data ?? []), waves.flatMap((r) => r.data ?? [])),
        key: startMs,
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [startMs]);

  // dati di un'altra ora: meglio "carico" che una classifica sbagliata
  const fresh = startMs !== null && state.key === startMs;
  return { loading: !fresh, error: fresh ? state.error : null, bySpot: fresh ? state.bySpot : null };
}

export type DriveTableState = { status: "carico" | "pronta" | "assente"; table: DriveTable | null };

/** Tabella dei tempi di guida: chiesta a ogni apertura del pannello, scaricata una volta sola. */
export function useDriveTable(enabled: boolean): DriveTableState {
  const [state, setState] = useState<DriveTableState>({ status: "carico", table: null });
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    loadDriveTable().then(
      (table) => !cancelled && setState({ status: "pronta", table }),
      () => !cancelled && setState({ status: "assente", table: null }),
    );
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return state;
}
