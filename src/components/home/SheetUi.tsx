"use client";

import type { ReactNode } from "react";

/**
 * Pezzi condivisi dei tre pannelli della scheda spot (principale, dettaglio
 * orario, satellite): stessa cornice, stesse spaziature, stessa gerarchia —
 * così i pannelli sembrano parte dello stesso sistema e non tre card diverse.
 */
export function SheetShell({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-20 flex max-h-[78dvh] flex-col rounded-t-2xl border-t border-ocean-700 bg-ocean-900 shadow-[0_-12px_40px_rgb(0_0_0/0.55)]">
      {scroll ? <div className="sp-scroll min-h-0 overflow-y-auto">{children}</div> : children}
    </div>
  );
}

/** Intestazione dei pannelli secondari: freccia indietro + titolo + sottotitolo. */
export function SheetHeader({
  title,
  subtitle,
  onBack,
}: {
  title: string;
  subtitle: string;
  onBack: () => void;
}) {
  return (
    <header className="flex shrink-0 items-center gap-2 px-3 pt-4 pb-3">
      <button
        type="button"
        onClick={onBack}
        aria-label="Torna alla scheda spot"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-haze transition-colors hover:bg-ocean-800 hover:text-foam"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
          <path
            d="M10 3.5 5.5 8l4.5 4.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <div className="min-w-0">
        <h2 className="truncate text-[16px] font-semibold leading-tight text-foam">{title}</h2>
        <p className="text-[11px] uppercase tracking-[0.14em] text-haze">{subtitle}</p>
      </div>
    </header>
  );
}

/**
 * Tile dato: label → valore → unità → contesto, con il valore come unico
 * elemento "forte". Il valore resta sempre in inchiostro neutro; un eventuale
 * allarme vive nel contesto, con glifo + parola (mai colore da solo).
 */
export function Metric({
  label,
  value,
  unit,
  context,
  alert = false,
}: {
  label: string;
  value: string;
  unit: string;
  context?: string;
  alert?: boolean;
}) {
  return (
    <div className="bg-ocean-850 px-3 py-2">
      <span className="block text-[10px] font-medium uppercase tracking-[0.14em] text-haze">
        {label}
      </span>
      <span className="mt-1 flex items-baseline gap-1">
        <span className="text-[24px] font-semibold leading-none tracking-[-0.02em] text-foam">
          {value}
        </span>
        <span className="text-[13px] leading-none text-mist">{unit}</span>
      </span>
      {context && (
        <span
          className={`mt-1 block truncate text-[11px] ${alert ? "text-risk-amber" : "text-haze"}`}
        >
          {alert ? `⚠ ${context}` : context}
        </span>
      )}
    </div>
  );
}

/** Riga di navigazione verso un pannello secondario. */
export function SheetNavRow({
  label,
  hint,
  onClick,
}: {
  label: string;
  hint?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center justify-between rounded-xl border border-ocean-700 bg-ocean-800/70 px-3 py-2.5 text-left transition-colors hover:border-ocean-600 hover:bg-ocean-800"
    >
      <span className="text-[13px] font-medium text-foam">{label}</span>
      <span className="flex items-center gap-2">
        {hint && <span className="text-[11px] text-haze">{hint}</span>}
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden className="text-haze">
          <path
            d="M6 3.5 10.5 8 6 12.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </button>
  );
}
