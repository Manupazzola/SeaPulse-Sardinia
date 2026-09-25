"use client";

import { useEffect, useRef, useState } from "react";
import { parseSkyGrid, skyGridUrl, type SkyGrid } from "./skyGrid";

type State = { grid: SkyGrid | null; loading: boolean; error: string | null };

/**
 * Scarica la griglia nuvole/pioggia UNA volta, alla prima attivazione della
 * modalità cielo (non a ogni apertura dell'app: sono ~120 punti Open-Meteo,
 * inutile chiederli a chi non guarda il livello).
 */
export function useSkyGrid(enabled: boolean): State {
  const [state, setState] = useState<State>({ grid: null, loading: false, error: null });
  // Ref, non stato: cambiarlo non deve ri-eseguire l'effetto (il cleanup
  // annullerebbe la richiesta appena partita).
  const requested = useRef(false);

  useEffect(() => {
    if (!enabled || requested.current) return;
    requested.current = true;
    let cancelled = false;
    let done = false;
    (async () => {
      setState({ grid: null, loading: true, error: null });
      try {
        const res = await fetch(skyGridUrl());
        if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
        const grid = parseSkyGrid(await res.json());
        done = true;
        if (!cancelled) setState({ grid, loading: false, error: null });
      } catch (e) {
        done = true;
        if (!cancelled) setState({ grid: null, loading: false, error: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      cancelled = true;
      // Uscito dalla modalità cielo a richiesta in corso: si riprova al
      // prossimo ingresso invece di restare per sempre "in caricamento".
      if (!done) requested.current = false;
    };
  }, [enabled]);

  return state;
}
