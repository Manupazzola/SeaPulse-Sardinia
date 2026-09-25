"use client";

import { RAIN_STOPS } from "@/lib/home/skyGrid";

type Props = { loading: boolean; error: string | null };

/** Legenda compatta del livello nuvole/pioggia, sopra il toggle modalità. */
export function SkyLegend({ loading, error }: Props) {
  const gradient = `linear-gradient(to right, ${RAIN_STOPS.map(([, [r, g, b]]) => `rgb(${r} ${g} ${b})`).join(", ")})`;
  return (
    <div className="w-[168px] rounded-lg border border-line bg-panel/90 px-2.5 py-2 text-[11px] text-ink-2 shadow-[var(--sp-shadow-float)] backdrop-blur">
      {error ? (
        <p className="text-risk-red">Meteo non disponibile: {error}</p>
      ) : loading ? (
        <p>Carico nuvole e pioggia…</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-6 rounded-sm border border-line bg-[rgb(236_241_246/0.6)]" />
            <span>Nuvole (più bianco = più coperto)</span>
          </div>
          <div>
            <div className="mb-0.5">Pioggia mm/h</div>
            <div className="h-2 rounded-sm" style={{ background: gradient }} />
            <div className="tabular mt-0.5 flex justify-between text-ink-3">
              {RAIN_STOPS.map(([mm]) => (
                <span key={mm}>{mm}</span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
