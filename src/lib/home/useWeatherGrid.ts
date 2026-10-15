"use client";

import { useEffect, useRef, useState } from "react";
import { weatherGridFromWire, type WeatherGrid, type WeatherGridWire } from "./weatherGrid";

type State = { grid: WeatherGrid | null; loading: boolean; error: string | null };

/**
 * Scarica la griglia meteo (nuvole, pioggia, vento) UNA volta, alla prima
 * attivazione di un livello a macchie, dal nostro server (/api/grid/weather,
 * con cache) — mai direttamente dalla sorgente dati. Non si ripete cambiando
 * livello o ora.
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
        const res = await fetch("/api/grid/weather");
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error ?? `griglia meteo ${res.status}`);
        const grid = weatherGridFromWire(body as WeatherGridWire);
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
