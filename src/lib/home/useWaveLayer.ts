"use client";

import { useEffect, useRef, useState } from "react";
import { parseWaveGrid, waveGridUrl, type Coastline, type WaveGrid } from "./waveLayer";

type State = { grid: WaveGrid | null; coast: Coastline | null; loading: boolean; error: string | null };

/**
 * Griglia onde (Marine API) + contorno della costa per la maschera,
 * scaricati insieme e UNA volta, alla prima apertura della modalità mare.
 */
export function useWaveLayer(enabled: boolean): State {
  const [state, setState] = useState<State>({ grid: null, coast: null, loading: false, error: null });
  // Ref, non stato: cambiarlo non deve ri-eseguire l'effetto (il cleanup
  // annullerebbe la richiesta appena partita).
  const requested = useRef(false);

  useEffect(() => {
    if (!enabled || requested.current) return;
    requested.current = true;
    let cancelled = false;
    let done = false;
    (async () => {
      setState({ grid: null, coast: null, loading: true, error: null });
      try {
        const [gridRes, coastRes] = await Promise.all([fetch(waveGridUrl()), fetch("/coastline.json")]);
        if (!gridRes.ok) throw new Error(`Open-Meteo Marine ${gridRes.status}`);
        if (!coastRes.ok) throw new Error(`costa ${coastRes.status}`);
        const grid = parseWaveGrid(await gridRes.json());
        const coast = (await coastRes.json()) as Coastline;
        done = true;
        if (!cancelled) setState({ grid, coast, loading: false, error: null });
      } catch (e) {
        done = true;
        if (!cancelled) setState({ grid: null, coast: null, loading: false, error: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      cancelled = true;
      // Uscito dalla modalità mare a richiesta in corso: si riprova al
      // prossimo ingresso invece di restare per sempre "in caricamento".
      if (!done) requested.current = false;
    };
  }, [enabled]);

  return state;
}
