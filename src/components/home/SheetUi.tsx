"use client";

import type { ReactNode } from "react";
import { useInfoTip } from "./InfoTip";
import type { GlossaryKey } from "@/lib/home/glossary";

/**
 * Pezzi condivisi dei tre pannelli della scheda spot (principale, dettaglio
 * orario, satellite): stessa cornice, stesse spaziature, stessa gerarchia —
 * così i pannelli sembrano parte dello stesso sistema e non tre card diverse.
 *
 * `variant="sheet"` (default, mobile): bottom sheet flottante sopra la mappa.
 * `variant="panel"` (desktop): pannello flottante agganciato a sinistra della
 * mappa, stessa logica di apertura del bottom sheet mobile — compare solo
 * quando c'è uno spot selezionato, la mappa resta sempre a piena larghezza.
 */
export function SheetShell({
  children,
  scroll = true,
  variant = "sheet",
}: {
  children: ReactNode;
  scroll?: boolean;
  variant?: "sheet" | "panel";
}) {
  const shell =
    variant === "sheet"
      ? "absolute inset-x-0 bottom-0 z-20 max-h-[78dvh] rounded-t-2xl border-t border-line bg-panel shadow-[0_-12px_40px_rgb(0_0_0/0.55)]"
      : "absolute inset-y-0 left-0 z-20 w-[400px] border-r border-line bg-panel shadow-[12px_0_40px_rgb(0_0_0/0.35)]";
  // Con una scheda "sheet" aperta la pillola dell'ora è nascosta (page.tsx:
  // l'ora si cambia dentro la scheda), quindi in fondo non serve più
  // riservarle spazio — solo il margine per la barra home dell'iPhone.
  const bottomReserve = variant === "sheet" ? "pb-[calc(env(safe-area-inset-bottom)+16px)]" : "pb-4";
  return (
    <div className={`flex flex-col ${shell}`}>
      {scroll ? (
        <div className={`sp-scroll min-h-0 overflow-y-auto ${bottomReserve}`}>{children}</div>
      ) : (
        children
      )}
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
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-card-2 hover:text-ink"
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
        <h2 className="truncate text-[16px] font-semibold leading-tight text-ink">{title}</h2>
        <p className="text-[11px] uppercase tracking-[0.14em] text-ink-3">{subtitle}</p>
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
  info,
}: {
  label: string;
  value: string;
  unit: string;
  context?: string;
  alert?: boolean;
  /** Termine del glossario: aggiunge il pulsante "i" accanto all'etichetta. */
  info?: GlossaryKey;
}) {
  // hook sempre chiamato (regole degli hook), mostrato solo se c'è `info`
  const tip = useInfoTip(info ?? "onda");
  return (
    <div className="bg-card px-3 py-2">
      <span className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">
        {label}
        {info && tip.button}
      </span>
      <span className="mt-1 flex items-baseline gap-1">
        <span className="text-[24px] font-semibold leading-none tracking-[-0.02em] text-ink">
          {value}
        </span>
        <span className="text-[13px] leading-none text-ink-2">{unit}</span>
      </span>
      {context && (
        <span
          className={`mt-1 block truncate text-[11px] ${alert ? "text-risk-amber" : "text-ink-3"}`}
        >
          {alert ? `⚠ ${context}` : context}
        </span>
      )}
      {info && tip.panel}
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
      className="flex items-center justify-between rounded-xl border border-line bg-card/70 px-3 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-card-2"
    >
      <span className="text-[13px] font-medium text-ink">{label}</span>
      <span className="flex items-center gap-2">
        {hint && <span className="text-[11px] text-ink-3">{hint}</span>}
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden className="text-ink-3">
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
