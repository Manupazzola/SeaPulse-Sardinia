"use client";

import { useEffect, useRef, useState } from "react";
import { parseWeatherGrid, weatherGridUrl, type WeatherGrid } from "./weatherGrid";

type State = { grid: WeatherGrid | null; loading: boolean; error: string | null };

/**
 * Scarica la griglia meteo (nuvole, pioggia, vento) UNA volta, alla prima
 * attivazione di un livello a macchie — sono ~170 punti Open-Meteo in una
 * sola richiesta, non si ripete cambiando livello o ora.
 */
export function useWeatherGrid(enabled: boolean): State {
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
        const res = await fetch(weatherGridUrl());
        if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
        const grid = parseWeatherGrid(await res.json());
        done = true;
        if (!cancelled) setState({ grid, loading: false, error: null });
      } catch (e) {
        done = true;
        if (!cancelled) setState({ grid: null, loading: false, error: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      cancelled = true;
      // Uscito dai livelli a macchie a richiesta in corso: si riprova al
      // prossimo ingresso invece di restare per sempre "in caricamento".
      if (!done) requested.current = false;
    };
  }, [enabled]);

  return state;
}
