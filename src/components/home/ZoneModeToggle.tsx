"use client";

import type { ZoneMode } from "./MapView";

type Props = {
  mode: ZoneMode;
  onChange: (mode: ZoneMode) => void;
};

const LABEL: Record<ZoneMode, string> = { wind: "Vento", wave: "Onde", sky: "Nuvole e pioggia" };
const NEXT: Record<ZoneMode, ZoneMode> = { wind: "wave", wave: "sky", sky: "wind" };

/**
 * Interruttore globale vento → onde → nuvole/pioggia per la mappa: un tap cambia cosa
 * mostrano TUTTI i marker insieme. Bottone icona singolo (36px, stesso
 * trattamento di ThemeToggle) invece della pillola con le due etichette —
 * quella, larga ~160px e ancorata a sinistra, finiva per sovrapporsi allo
 * slider orario centrato sulle larghezze da telefono reale (segnalato
 * dall'utente, invisibile sugli schermi larghi usati finora per i test).
 */
export function ZoneModeToggle({ mode, onChange }: Props) {
  const next = NEXT[mode];
  return (
    <button
      type="button"
      onClick={() => onChange(next)}
      title={`Marker zona: ${LABEL[mode]} — tocca per passare a ${LABEL[next]}`}
      aria-label={`Marker zona: ${LABEL[mode]}. Tocca per passare a ${LABEL[next]}`}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-panel/90 text-ink-2 shadow-[var(--sp-shadow-float)] backdrop-blur transition-colors hover:text-ink"
    >
      {mode === "wind" ? <WindIcon /> : mode === "wave" ? <WaveIcon /> : <SkyIcon />}
    </button>
  );
}

function WindIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M2 5.5h8a2 2 0 1 0-2-2M2 8.5h11a2 2 0 1 1-2 2M2 11.5h6a1.5 1.5 0 1 1-1.5 1.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function WaveIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M1.5 6.5c1.2-1.4 2.4-1.4 3.6 0s2.4 1.4 3.6 0 2.4-1.4 3.6 0 2.4 1.4 3.6 0M1.5 11c1.2-1.4 2.4-1.4 3.6 0s2.4 1.4 3.6 0 2.4-1.4 3.6 0 2.4 1.4 3.6 0"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SkyIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M4.5 10h7a2.5 2.5 0 0 0 .3-4.98A3.5 3.5 0 0 0 5 5.6 2.2 2.2 0 0 0 4.5 10Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M6 12l-.6 1.6M9 12l-.6 1.6M12 12l-.6 1.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
