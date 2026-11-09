"use client";

import { nextOverride, THEME_CHANGE_EVENT, THEME_STORAGE_KEY } from "@/lib/home/sunTheme";
import { t } from "@/lib/i18n/t";

/**
 * Un solo bottone, due icone: quella coerente col tema in uso è nascosta via
 * CSS (selettori su [data-theme], vedi globals.css), quindi niente stato React.
 * Design S4: il tema segue il sole (`sunTheme.ts`); il bottone forza l'opposto
 * solo fino al prossimo alba/tramonto, e ripremuto torna all'automatico. Chi
 * applica il tema è lo script di <head>: qui si salva la scelta e lo si avvisa.
 */
export function ThemeToggle() {
  const handleClick = () => {
    try {
      const next = nextOverride(window.localStorage.getItem(THEME_STORAGE_KEY), Date.now());
      if (next) window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(next));
      else window.localStorage.removeItem(THEME_STORAGE_KEY);
    } catch {
      // localStorage non disponibile: il tema resta quello del sole.
    }
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={t("theme.toggle")}
      className="theme-toggle flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-panel/90 text-ink-2 shadow-[var(--sp-shadow-float)] backdrop-blur transition-colors hover:text-ink"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="icon-sun">
        <circle cx="8" cy="8" r="3.25" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M8 1.5v1.4M8 13.1v1.4M14.5 8h-1.4M2.9 8H1.5M12.6 3.4l-1 1M4.4 11.6l-1 1M12.6 12.6l-1-1M4.4 4.4l-1-1"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="icon-moon">
        <path
          d="M13.5 9.6A5.75 5.75 0 1 1 6.4 2.5a4.6 4.6 0 0 0 7.1 7.1Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
