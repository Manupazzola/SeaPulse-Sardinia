"use client";

import type { HourlyPoint, HourlySpotDetailState, Trend } from "@/lib/home/useHourlySpotDetail";
import { formatDayLabel, formatTimeLabel } from "@/lib/home/hourOffset";
import type { RiskColor } from "@/lib/supabase/enums";
import { SURF_LEVEL_LABEL, SURF_LEVELS } from "@/lib/home/surfLevel";
import { SheetShell, SheetHeader } from "./SheetUi";

const RISK_COLOR: Record<RiskColor, string> = {
  verde: "var(--color-risk-green)",
  giallo: "var(--color-risk-amber)",
  rosso: "var(--color-risk-red)",
};

const RISK_SYMBOL: Record<RiskColor, string> = { verde: "✓", giallo: "!", rosso: "✕" };

/**
 * Riferimento minimo della scala barre. Scalare sul massimo della finestra
 * renderebbe "piena" anche una giornata da 0,3m: con un fondo scala di 2m una
 * mareggiata riempie la barra e una giornata piatta *sembra* piatta.
 */
const MIN_SCALE_M = 2;

type Props = {
  spotName: string;
  detail: HourlySpotDetailState;
  onBack: () => void;
  variant?: "sheet" | "panel";
};

export function HourlyDetailView({ spotName, detail, onBack, variant = "sheet" }: Props) {
  const maxWave = Math.max(
    MIN_SCALE_M,
    ...detail.points.map((p) => p.waveHeightM ?? 0),
  );

  // Raggruppa per giornata: il giorno vive nell'intestazione, le righe tengono solo l'ora.
  const days: { label: string; points: HourlyPoint[] }[] = [];
  for (const point of detail.points) {
    const label = formatDayLabel(point.hourOffset);
    const last = days[days.length - 1];
    if (last && last.label === label) last.points.push(point);
    else days.push({ label, points: [point] });
  }

  return (
    <SheetShell scroll={false} variant={variant}>
      <SheetHeader title={spotName} subtitle="Dettaglio orario · ogni 3h" onBack={onBack} />

      {detail.loading && <p className="px-4 pb-6 text-sm text-ink-3">Carico i dati…</p>}
      {detail.error && (
        <p className="px-4 pb-6 text-sm text-risk-red">Dati non disponibili: {detail.error}</p>
      )}

      {!detail.loading && !detail.error && (
        // pb-16 in variant "sheet": la pillola dell'ora galleggia sopra la
        // scheda (z-30), questo spazio evita che l'ultima riga ci finisca sotto.
        <div className={`sp-scroll min-h-0 overflow-y-auto ${variant === "sheet" ? "pb-16" : "pb-4"}`}>
          <div className="grid grid-cols-[46px_34px_1fr_38px_62px] items-center gap-x-2 px-4 pb-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-ink-3">
            <span>Ora</span>
            {/* iniziali dei livelli sopra i due pallini: B(eginner) S(urfer) */}
            <span className="flex justify-center gap-1.5" aria-hidden>
              {SURF_LEVELS.map((level) => (
                <span key={level} className="w-3.5 text-center">
                  {SURF_LEVEL_LABEL[level][0]}
                </span>
              ))}
            </span>
            <span>Onda</span>
            <span className="text-right">Per.</span>
            <span className="text-right">Vento</span>
          </div>

          {days.map((day) => (
            <section key={day.label}>
              <h3 className="sticky top-0 z-10 bg-panel/95 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-soft backdrop-blur">
                {day.label}
              </h3>
              {day.points.map((p) => (
                <HourRow key={p.hourOffset} point={p} maxWave={maxWave} />
              ))}
            </section>
          ))}
        </div>
      )}
    </SheetShell>
  );
}

function HourRow({ point, maxWave }: { point: HourlyPoint; maxWave: number }) {
  const widthPct =
    point.waveHeightM !== null ? Math.max(2, (point.waveHeightM / maxWave) * 100) : 0;

  return (
    <div className="grid grid-cols-[46px_34px_1fr_38px_62px] items-center gap-x-2 border-t border-line px-4 py-2">
      <span className="tabular text-[12px] text-ink-2">{formatTimeLabel(point.hourOffset)}</span>

      <span className="flex justify-center gap-1.5">
        {SURF_LEVELS.map((level) => {
          const color = point.colors[level];
          return color ? (
            <span
              key={level}
              className="flex h-3.5 w-3.5 items-center justify-center rounded-full text-[8px] font-bold text-on-accent"
              style={{ backgroundColor: RISK_COLOR[color] }}
              aria-label={`${SURF_LEVEL_LABEL[level]}: ${color}`}
            >
              {RISK_SYMBOL[color]}
            </span>
          ) : (
            <span key={level} className="h-3.5 w-3.5" />
          );
        })}
      </span>

      {/* Barra: cresce da una baseline comune a sinistra, estremità arrotondata */}
      <span className="flex items-center gap-2">
        <span className="h-2 flex-1 overflow-hidden rounded-full bg-card-2">
          {point.waveHeightM !== null && (
            <span
              className="block h-full rounded-r-full bg-data"
              style={{ width: `${widthPct}%` }}
            />
          )}
        </span>
        <span className="tabular w-11 shrink-0 text-right text-[12px] font-semibold text-ink">
          {point.waveHeightM !== null ? `${point.waveHeightM.toFixed(1)}m` : "—"}
        </span>
        <TrendGlyph trend={point.trend} />
      </span>

      <span className="tabular text-right text-[12px] text-ink-2">
        {point.periodS !== null ? `${point.periodS.toFixed(0)}s` : "—"}
      </span>

      <span className="flex items-center justify-end gap-1">
        {point.windDirectionDeg !== null && <WindArrow directionDeg={point.windDirectionDeg} />}
        <span className="tabular text-[12px] text-ink-2">
          {point.windSpeedKt !== null ? `${Math.round(point.windSpeedKt)}kt` : "—"}
        </span>
      </span>
    </div>
  );
}

function TrendGlyph({ trend }: { trend: Trend }) {
  if (!trend || trend === "stabile") return <span className="w-2.5" />;
  const rising = trend === "crescita";
  return (
    <span
      className={`w-2.5 text-[11px] leading-none ${rising ? "text-accent-soft" : "text-ink-3"}`}
      aria-label={rising ? "onda in crescita" : "onda in calo"}
    >
      {rising ? "↑" : "↓"}
    </span>
  );
}

/** Freccia nella direzione VERSO cui soffia il vento (stessa convenzione della bussola). */
function WindArrow({ directionDeg }: { directionDeg: number }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      className="shrink-0 text-ink-3"
      style={{ transform: `rotate(${(directionDeg + 180) % 360}deg)` }}
      aria-hidden
    >
      <path
        d="M6 1.5v9M6 1.5 3.5 4.5M6 1.5l2.5 3"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}
