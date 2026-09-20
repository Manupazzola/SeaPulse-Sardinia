"use client";

import type { ZoneMode } from "./MapView";

type Props = {
  mode: ZoneMode;
  onChange: (mode: ZoneMode) => void;
};

/**
 * Interruttore globale vento/onde per i marker zona: un tap cambia cosa
 * mostrano TUTTI i marker insieme, stesso linguaggio "pillola" dello
 * slider dell'ora (bg-panel/92 + blur), scelto dall'utente al posto di un
 * toggle per-marker per restare prevedibile con un solo posto da guardare.
 */
export function ZoneModeToggle({ mode, onChange }: Props) {
  return (
    <div
      role="group"
      aria-label="Cosa mostrano i marker delle zone"
      className="flex items-center gap-0.5 rounded-full border border-line bg-panel/92 p-1 shadow-[var(--sp-shadow-float)] backdrop-blur"
    >
      <ModeButton active={mode === "wind"} onClick={() => onChange("wind")}>
        <WindIcon />
        Vento
      </ModeButton>
      <ModeButton active={mode === "wave"} onClick={() => onChange("wave")}>
        <WaveIcon />
        Onde
      </ModeButton>
    </div>
  );
}

function ModeButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors ${
        active ? "bg-accent text-on-accent" : "text-ink-2 hover:bg-card-2 hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function WindIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden>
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
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden>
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
