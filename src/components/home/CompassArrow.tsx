"use client";

import { t } from "@/lib/i18n/t";

type Props = {
  /** Direzione meteo (da dove arriva il vento), gradi 0-360. */
  directionDeg: number;
  /** Se true, la bussola sta sopra un'immagine: colori ad alto contrasto sul fondo foto. */
  overPhoto?: boolean;
  /**
   * Badge piccolo (~56px): niente lettera N, che a quella dimensione sarebbe
   * illeggibile — lo stesso viewBox serve due misure molto diverse.
   */
  compact?: boolean;
};

const TICKS = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Bussola 0-360° con ago del vento, condivisa tra il badge compatto sempre
 * visibile nella scheda spot e la vista satellitare a schermo intero. L'ago
 * punta VERSO dove soffia il vento (flusso), non da dove arriva — convenzione
 * Windy/Windfinder.
 */
export function CompassArrow({ directionDeg, overPhoto = false, compact = false }: Props) {
  const arrowRotation = (directionDeg + 180) % 360;

  const ring = overPhoto ? "rgba(255,255,255,0.55)" : "var(--color-line)";
  const face = overPhoto ? "rgba(5,18,28,0.35)" : "var(--color-surface)";
  const tick = overPhoto ? "rgba(255,255,255,0.75)" : "var(--color-line-strong)";
  const label = overPhoto ? "#ffffff" : "var(--color-ink-3)";
  // Un contorno scuro attorno all'ago (non solo il riempimento ciano) legge
  // bene sopra QUALSIASI punto della foto — sabbia chiara, acqua, tetti —
  // dove il solo ciano poteva perdersi per contrasto insufficiente.
  const needle = overPhoto ? "#8fe3f1" : "var(--color-accent-soft)";
  const needleOutline = overPhoto ? "rgba(5,18,28,0.85)" : "var(--color-surface)";
  const pivot = overPhoto ? "#ffffff" : "var(--color-ink)";

  return (
    <svg
      viewBox="0 0 100 100"
      className="h-full w-full overflow-visible"
      aria-label={t("compass.aria", { degrees: Math.round(directionDeg) })}
    >
      <circle cx="50" cy="50" r="46" fill={face} stroke={ring} strokeWidth="1.5" />

      {TICKS.map((deg) => (
        <line
          key={deg}
          x1="50"
          y1="8"
          x2="50"
          y2={deg % 90 === 0 ? 14 : 12}
          stroke={tick}
          strokeWidth={deg % 90 === 0 ? 2 : 1}
          strokeLinecap="round"
          transform={`rotate(${deg} 50 50)`}
        />
      ))}

      {!compact && (
        <text x="50" y="25" textAnchor="middle" fill={label} fontSize="7" fontWeight="600">
          N
        </text>
      )}

      {/* Ago come un unico dardo (testa + fusto), non più linea+triangolo
          separati: un solo path con fill+stroke inquadra tutta la forma con
          un contorno netto, niente giunzioni visibili al centro. */}
      <g transform={`rotate(${arrowRotation} 50 50)`} style={overPhoto ? { filter: "drop-shadow(0 1px 2px rgb(0 0 0 / 0.45))" } : undefined}>
        <path
          d="M50 15 L58 37 L51.5 32.5 L51.5 58 L48.5 58 L48.5 32.5 L42 37 Z"
          fill={needle}
          stroke={needleOutline}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      </g>

      <circle cx="50" cy="50" r="3" fill={pivot} stroke={needleOutline} strokeWidth="1.25" />
    </svg>
  );
}
