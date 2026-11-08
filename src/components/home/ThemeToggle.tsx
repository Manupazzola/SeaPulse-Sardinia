"use client";

import { applyTheme } from "@/lib/home/themePreference";
import { t } from "@/lib/i18n/t";

/**
 * Un solo bottone, due icone: quella coerente col tema RISOLTO in questo
 * momento è nascosta via CSS (selettori su [data-theme] + prefers-color-scheme,
 * gli stessi di globals.css) — niente stato React, quindi niente rischio di
 * mismatch tra render server e client. Il click legge il tema risolto solo
 * al bisogno e lo fissa esplicitamente sull'opposto.
 */
export function ThemeToggle() {
  const handleClick = () => {
    const root = document.documentElement;
    const explicit = root.dataset.theme;
    const resolvedDark =
      explicit === "dark" ||
      (explicit !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    const next = resolvedDark ? "light" : "dark";
    try {
      window.localStorage.setItem("seapulse:theme", next);
    } catch {
      // localStorage non disponibile: il tema resta applicato solo per questa sessione.
    }
    applyTheme(next);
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
