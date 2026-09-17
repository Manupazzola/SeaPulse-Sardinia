"use client";

import { useCallback, useSyncExternalStore } from "react";

// SUP rimosso dalla UI (identico a kayak: stesse zone, stesse soglie): un
// eventuale "sup" ancora in localStorage da prima di questa modifica ricade
// sul default invece di rompere isSportFilter.
export type SportFilter = "surf" | "kayak";

const STORAGE_KEY = "seapulse:lastSport";
const DEFAULT_SPORT: SportFilter = "surf";

function isSportFilter(value: string | null): value is SportFilter {
  return value === "surf" || value === "kayak";
}

function readStoredSport(): SportFilter {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isSportFilter(stored) ? stored : DEFAULT_SPORT;
  } catch {
    return DEFAULT_SPORT;
  }
}

const listeners = new Set<() => void>();

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function getServerSnapshot(): SportFilter {
  return DEFAULT_SPORT;
}

/**
 * L'app ricorda l'ultimo sport scelto tra le sessioni (brief HOME) — via
 * localStorage, nessun login richiesto. useSyncExternalStore invece di
 * useState+useEffect: legge una vera external store senza il pattern
 * "setState sincrono dentro un effetto" (scartato dal linter) e senza
 * mismatch di idratazione, dato che il valore lato server è sempre il default.
 */
export function useLastSport(): [SportFilter, (sport: SportFilter) => void] {
  const sport = useSyncExternalStore(subscribe, readStoredSport, getServerSnapshot);

  const setSport = useCallback((next: SportFilter) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // localStorage non disponibile (privacy mode, ecc.): non è fatale, si riparte dal default.
    }
    listeners.forEach((listener) => listener());
  }, []);

  return [sport, setSport];
}
