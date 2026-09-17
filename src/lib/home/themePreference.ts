"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * "system" = segue prefers-color-scheme (nessun attributo su <html>, vedi
 * globals.css). "light"/"dark" = scelta esplicita dell'utente, che vince
 * sulla preferenza di sistema. Stesso pattern useSyncExternalStore di
 * sportFilter.ts/surfLevel.ts.
 */
export type ThemePreference = "system" | "light" | "dark";

export const THEME_STORAGE_KEY = "seapulse:theme";
const DEFAULT_PREFERENCE: ThemePreference = "system";

function isThemePreference(value: string | null): value is ThemePreference {
  return value === "system" || value === "light" || value === "dark";
}

/** Applica la preferenza al DOM: unica fonte di verità per data-theme. */
export function applyTheme(pref: ThemePreference): void {
  if (pref === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", pref);
}

function readStoredPreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : DEFAULT_PREFERENCE;
  } catch {
    return DEFAULT_PREFERENCE;
  }
}

const listeners = new Set<() => void>();

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function getServerSnapshot(): ThemePreference {
  return DEFAULT_PREFERENCE;
}

export function useThemePreference(): [ThemePreference, (pref: ThemePreference) => void] {
  const preference = useSyncExternalStore(subscribe, readStoredPreference, getServerSnapshot);

  const setPreference = useCallback((next: ThemePreference) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // localStorage non disponibile: non fatale, resta applicato solo per questa sessione.
    }
    applyTheme(next);
    listeners.forEach((listener) => listener());
  }, []);

  return [preference, setPreference];
}

/**
 * Script inline eseguito in <head>, prima del paint: se l'utente ha già
 * scelto un tema esplicito lo riapplica subito, altrimenti resta sul
 * default "system" (nessun attributo, la preferenza OS decide via CSS).
 * Senza questo, ricaricando su un tema esplicito si vedrebbe un lampo del
 * tema di sistema prima che React idrati.
 */
export const NO_FLASH_THEME_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(t==="light"||t==="dark"){document.documentElement.setAttribute("data-theme",t);}}catch(e){}})();`;
