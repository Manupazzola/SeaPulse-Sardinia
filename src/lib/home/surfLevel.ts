"use client";

import { useCallback, useSyncExternalStore } from "react";

export type SurfLevel = "principiante" | "praticante";

const STORAGE_KEY = "seapulse:surfLevel";
const DEFAULT_LEVEL: SurfLevel = "principiante";

function isSurfLevel(value: string | null): value is SurfLevel {
  return value === "principiante" || value === "praticante";
}

function readStoredLevel(): SurfLevel {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isSurfLevel(stored) ? stored : DEFAULT_LEVEL;
  } catch {
    return DEFAULT_LEVEL;
  }
}

const listeners = new Set<() => void>();

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function getServerSnapshot(): SurfLevel {
  return DEFAULT_LEVEL;
}

/**
 * Livello autodichiarato dall'utente (brief: "nessun test di valutazione, ci
 * si fida della sua autovalutazione"). Nessun sistema di login ancora
 * costruito, quindi per ora resta locale come il sport — stesso pattern
 * useSyncExternalStore di sportFilter.ts (vedi lì per il perché rispetto a
 * useState+useEffect). Default "principiante": più prudente in assenza di
 * una scelta esplicita.
 */
export function useSurfLevel(): [SurfLevel, (level: SurfLevel) => void] {
  const level = useSyncExternalStore(subscribe, readStoredLevel, getServerSnapshot);

  const setLevel = useCallback((next: SurfLevel) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // localStorage non disponibile: non fatale, si riparte dal default.
    }
    listeners.forEach((listener) => listener());
  }, []);

  return [level, setLevel];
}
