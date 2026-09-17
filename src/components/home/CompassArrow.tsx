"use client";

type Props = {
  /** Direzione meteo (da dove arriva il vento), gradi 0-360. */
  directionDeg: number;
  /** Se true, disegna solo la freccia (per sovrapporla a uno sfondo esterno, es. satellite). */
  transparentBackground?: boolean;
};

/**
 * Bussola 0-360° con freccia vento, condivisa tra il badge compatto sempre
 * visibile nella scheda spot e la vista satellitare a schermo intero. La
 * freccia punta VERSO dove soffia il vento (flusso), non da dove arriva —
 * convenzione Windy/Windfinder.
 */
export function CompassArrow({ directionDeg, transparentBackground = false }: Props) {
  const arrowRotation = (directionDeg + 180) % 360;

  return (
    <svg
      viewBox="0 0 200 200"
      className="w-full h-full"
      aria-label={`Direzione vento: ${Math.round(directionDeg)}°`}
    >
      <circle
        cx="100"
        cy="100"
        r="94"
        fill={transparentBackground ? "rgba(0,0,0,0.15)" : "#f3f4f6"}
        stroke={transparentBackground ? "white" : "#d1d5db"}
        strokeWidth="2"
      />
      {(["N", "E", "S", "O"] as const).map((label, i) => {
        const positions = [
          { x: 100, y: 20 },
          { x: 180, y: 105 },
          { x: 100, y: 190 },
          { x: 20, y: 105 },
        ];
        return (
          <text
            key={label}
            x={positions[i].x}
            y={positions[i].y}
            textAnchor="middle"
            fill={transparentBackground ? "white" : "#6b7280"}
            fontSize="14"
            fontWeight="bold"
          >
            {label}
          </text>
        );
      })}
      <g transform={`rotate(${arrowRotation} 100 100)`}>
        <line x1="100" y1="100" x2="100" y2="40" stroke="#ef4444" strokeWidth="4" strokeLinecap="round" />
        <polygon points="100,28 90,50 110,50" fill="#ef4444" />
      </g>
      <circle cx="100" cy="100" r="5" fill={transparentBackground ? "white" : "#374151"} />
    </svg>
  );
}
