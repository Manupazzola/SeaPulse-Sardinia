"use client";

import { RAIN_STOPS, WIND_STOPS } from "@/lib/home/weatherGrid";
import { WAVE_BANDS } from "@/lib/home/waveLayer";
import { formatNumber, t } from "@/lib/i18n/t";

type Props = { loading: boolean; error: string | null };

function Status({ loading, error }: Props) {
  if (error) return <p className="text-risk-red-ink">{t("legend.error", { error })}</p>;
  if (loading) return <p>{t("legend.loading")}</p>;
  return null;
}

const BOX =
  "w-[168px] rounded-lg border border-line bg-panel/90 px-2.5 py-2 text-label text-ink-2 shadow-[var(--sp-shadow-float)] backdrop-blur";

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
      <div className="mb-0.5">{t("legend.rain")}</div>
      <div className="h-2 rounded-sm" style={{ background: gradient }} />
      <div className="tabular mt-0.5 flex justify-between text-ink-3">
        {RAIN_STOPS.map(([mm]) => (
          <span key={mm}>{formatNumber(mm)}</span>
        ))}
      </div>
    </div>
  );
}

/** Legenda vento: scala continua lilla, tacche ogni 5 kt (30+ = viola pieno). */
export function WindLegend({ loading, error }: Props) {
  if (loading || error) {
    return (
      <div className={BOX}>
        <Status loading={loading} error={error} />
      </div>
    );
  }
  const gradient = `linear-gradient(to right, ${WIND_STOPS.map(([, [r, g, b]]) => `rgb(${r} ${g} ${b})`).join(", ")})`;
  return (
    <div className={BOX}>
      <div className="mb-0.5">{t("legend.wind")}</div>
      <div className="h-2 rounded-sm" style={{ background: gradient }} />
      <div className="tabular mt-0.5 flex justify-between text-ink-3">
        {WIND_STOPS.map(([kt], i) => (
          <span key={kt}>{i === WIND_STOPS.length - 1 ? `${kt}+` : kt}</span>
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
  // bordi delle fasce in metri, con la virgola della lingua (prima "0.2" col punto)
  const labels = ["0", ...WAVE_BANDS.slice(0, -1).map(([max]) => formatNumber(max))];
  labels[labels.length - 1] += "+";
  return (
    <div className={BOX}>
      <div className="mb-1">{t("legend.wave")}</div>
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
