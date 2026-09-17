"use client";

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

  const ring = overPhoto ? "rgba(255,255,255,0.55)" : "var(--color-ocean-700)";
  const face = overPhoto ? "rgba(5,18,28,0.35)" : "var(--color-ocean-950)";
  const tick = overPhoto ? "rgba(255,255,255,0.75)" : "var(--color-ocean-600)";
  const label = overPhoto ? "#ffffff" : "var(--color-haze)";
  const needle = overPhoto ? "#7de4f5" : "var(--color-cyan-400)";

  return (
    <svg
      viewBox="0 0 100 100"
      className="h-full w-full"
      aria-label={`Direzione vento: ${Math.round(directionDeg)}°`}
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

      <g transform={`rotate(${arrowRotation} 50 50)`}>
        <line x1="50" y1="54" x2="50" y2="30" stroke={needle} strokeWidth="2.5" strokeLinecap="round" />
        <path d="M50 20 45 31h10z" fill={needle} />
      </g>

      <circle cx="50" cy="50" r="2.5" fill={overPhoto ? "#ffffff" : "var(--color-foam)"} />
    </svg>
  );
}
