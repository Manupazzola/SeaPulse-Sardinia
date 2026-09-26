"use client";

import { RAIN_STOPS, WIND_BANDS } from "@/lib/home/weatherGrid";
import { WAVE_BANDS } from "@/lib/home/waveLayer";

type Props = { loading: boolean; error: string | null };

function Status({ loading, error }: Props) {
  if (error) return <p className="text-risk-red">Meteo non disponibile: {error}</p>;
  if (loading) return <p>Carico il meteo…</p>;
  return null;
}

const BOX =
  "w-[168px] rounded-lg border border-line bg-panel/90 px-2.5 py-2 text-[11px] text-ink-2 shadow-[var(--sp-shadow-float)] backdrop-blur";

/** Legenda compatta della pioggia (le nuvole si leggono da sole: velo
 *  bianco, più coperto = più bianco), sopra il selettore livello. */
export function SkyLegend({ loading, error }: Props) {
  if (loading || error) {
    return (
      <div className={BOX}>
        <Status loading={loading} error={error} />
      </div>
    );
  }
  const gradient = `linear-gradient(to right, ${RAIN_STOPS.map(([, [r, g, b]]) => `rgb(${r} ${g} ${b})`).join(", ")})`;
  return (
    <div className={BOX}>
      <div className="mb-0.5">Pioggia mm/h</div>
      <div className="h-2 rounded-sm" style={{ background: gradient }} />
      <div className="tabular mt-0.5 flex justify-between text-ink-3">
        {RAIN_STOPS.map(([mm]) => (
          <span key={mm}>{mm}</span>
        ))}
      </div>
    </div>
  );
}

/** Legenda vento: le tre fasce del semaforo già confermate (nodi). */
export function WindLegend({ loading, error }: Props) {
  if (loading || error) {
    return (
      <div className={BOX}>
        <Status loading={loading} error={error} />
      </div>
    );
  }
  const labels = ["< 6", "6–12", "12–20", "≥ 20"];
  return (
    <div className={BOX}>
      <div className="mb-1">Vento kt</div>
      <div className="flex gap-1">
        {WIND_BANDS.map(([max, [r, g, b]], i) => (
          <div key={max} className="flex flex-1 flex-col items-center gap-0.5">
            <span className="h-2 w-full rounded-sm" style={{ background: `rgb(${r} ${g} ${b})` }} />
            <span className="tabular text-ink-3">{labels[i]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Legenda onde: le 5 fasce in metri già decise per le onde. */
export function WaveLegend({ loading, error }: Props) {
  if (loading || error) {
    return (
      <div className={BOX}>
        <Status loading={loading} error={error} />
      </div>
    );
  }
  const labels = ["0", "0.2", "0.7", "1.5", "2.5", "3.5+"];
  return (
    <div className={BOX}>
      <div className="mb-1">Onda m</div>
      <div className="flex h-2 overflow-hidden rounded-sm">
        {WAVE_BANDS.map(([max, [r, g, b]]) => (
          <span key={max} className="flex-1" style={{ background: `rgb(${r} ${g} ${b})` }} />
        ))}
      </div>
      <div className="tabular mt-0.5 flex justify-between text-ink-3">
        {labels.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </div>
    </div>
  );
}
