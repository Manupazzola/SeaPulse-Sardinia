"use client";

import type { HourlyPoint, HourlySpotDetailState, Trend } from "@/lib/home/useHourlySpotDetail";
import { formatDayLabel, formatTimeLabel } from "@/lib/home/hourOffset";
import { isHeavyEnergy } from "@/lib/engine/energy";
import { SheetShell, SheetHeader } from "./SheetUi";
import { LightningIcon } from "./ThunderAlertCard";
import { LoadError } from "@/components/ui/Notice";
import { formatFixed, t } from "@/lib/i18n/t";

/**
 * Riferimento minimo della scala barre. Scalare sul massimo della finestra
 * renderebbe "piena" anche una giornata da 0,3m: con un fondo scala di 2m una
 * mareggiata riempie la barra e una giornata piatta *sembra* piatta.
 */
const MIN_SCALE_M = 2;

// Colonne condivise da intestazione e righe. Energia a 58 px (era 48) dal design S3:
// con le etichette a 11 px "ENERGIA" (58 px) usciva dalla colonna e toccava "ONDA".
const COLS = "grid grid-cols-[48px_58px_1fr_34px_58px]";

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
      <SheetHeader title={spotName} subtitle={t("hourly.subtitle")} onBack={onBack} />

      {detail.loading && <p className="px-4 pb-6 text-body text-ink-3">{t("common.loadingData")}</p>}
      {detail.error && (
        <LoadError className="px-4 pb-6" title={t("common.dataUnavailable")} detail={detail.error} />
      )}

      {!detail.loading && !detail.error && (
        // niente spazio extra in fondo: nel dettaglio orario lo slider è nascosto (page.tsx)
        <div className="sp-scroll min-h-0 overflow-y-auto pb-4">
          <div className={`${COLS} items-center gap-x-2 px-4 pb-1.5 type-overline font-medium text-ink-3`}>
            <span>{t("hourly.col.time")}</span>
            {/* al posto dei semafori (già nella scheda): l'energia dell'onda */}
            <span className="text-right">{t("hourly.col.energy")}</span>
            <span>{t("hourly.col.wave")}</span>
            <span className="text-right">{t("hourly.col.period")}</span>
            <span className="text-right">{t("hourly.col.wind")}</span>
          </div>

          {days.map((day) => (
            <section key={day.label}>
              <h3 className="sticky top-0 z-10 bg-panel/95 px-4 py-1.5 type-eyebrow font-semibold text-accent-soft backdrop-blur">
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
    <div className={`${COLS} items-center gap-x-2 border-t border-line px-4 py-2`}>
      <span className="tabular flex items-center gap-1 text-caption text-ink-2">
        {formatTimeLabel(point.hourOffset)}
        {point.thunder && (
          <span
            className="text-risk-amber-ink"
            title={t(point.hail ? "thunder.whatHail" : "thunder.what")}
            aria-label={t(point.hail ? "thunder.whatHail" : "thunder.what")}
          >
            <LightningIcon size={11} />
          </span>
        )}
      </span>

      <span
        className={`tabular text-right text-caption ${
          point.energyKj !== null && isHeavyEnergy(point.energyKj) ? "font-semibold text-risk-amber-ink" : "text-ink-2"
        }`}
        title={point.energyKj !== null && isHeavyEnergy(point.energyKj) ? t("metric.heavySeaTitle") : undefined}
      >
        {point.energyKj !== null ? (
          <>
            {Math.round(point.energyKj)}
            <span className="pl-0.5 text-micro font-normal text-ink-3">kJ</span>
          </>
        ) : (
          "—"
        )}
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
        <span className="tabular w-11 shrink-0 text-right text-caption font-semibold text-ink">
          {point.waveHeightM !== null ? `${formatFixed(point.waveHeightM)}m` : "—"}
        </span>
        <TrendGlyph trend={point.trend} />
      </span>

      <span className="tabular text-right text-caption text-ink-2">
        {point.periodS !== null ? `${Math.round(point.periodS)}s` : "—"}
      </span>

      <span className="flex items-center justify-end gap-1">
        {point.windDirectionDeg !== null && <WindArrow directionDeg={point.windDirectionDeg} />}
        <span className="tabular text-caption text-ink-2">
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
      className={`w-2.5 text-label leading-none ${rising ? "text-accent-soft" : "text-ink-3"}`}
      aria-label={t(rising ? "trend.up" : "trend.down")}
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
