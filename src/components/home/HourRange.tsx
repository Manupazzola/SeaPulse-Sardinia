"use client";

import { daySegments, FORECAST_HOURS } from "@/lib/home/hourOffset";
import { t } from "@/lib/i18n/t";

export const HOUR_OFFSET_MIN = 0;
export const HOUR_OFFSET_MAX = FORECAST_HOURS;
const MIN = HOUR_OFFSET_MIN;
const MAX = HOUR_OFFSET_MAX;
/** Diametro del pollice (vedi `.sp-range` in globals.css): le tacche e le
 *  etichette dei giorni si allineano al suo centro, non al bordo della barra. */
const THUMB_PX = 22;

type Props = {
  value: number;
  onChange: (hourOffset: number) => void;
  /** Chiamato quando l'utente tocca la barra (per tenere aperta la pillola). */
  onPointerDown?: () => void;
  className?: string;
};

/**
 * Barra dei 7 giorni, condivisa dalla pillola fluttuante e dalla scheda spot
 * (S4, 11/11): pollice grande e area di tocco alta per trascinare col
 * pollice, tacca a ogni mezzanotte italiana e sotto il nome del giorno
 * (Oggi, gio, ven…), così si capisce dove si è anche senza leggere l'ora.
 */
export function HourRange({ value, onChange, onPointerDown, className = "" }: Props) {
  const progress = ((value - MIN) / (MAX - MIN)) * 100;
  const segments = daySegments(MAX);
  // posizione (in % della larghezza utile) del centro del pollice a un'ora data
  const at = (h: number) => `calc(${THUMB_PX / 2}px + ${(h - MIN) / (MAX - MIN)} * (100% - ${THUMB_PX}px))`;
  return (
    <div className={className}>
      <div className="relative">
        {segments.slice(1).map(({ start }) => (
          <span
            key={start}
            aria-hidden
            className="pointer-events-none absolute top-1/2 h-3 w-px -translate-y-1/2 bg-ink-3/60"
            style={{ left: at(start) }}
          />
        ))}
        <input
          type="range"
          min={MIN}
          max={MAX}
          step={1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerDown={onPointerDown}
          className="sp-range w-full touch-none"
          style={{ "--sp-progress": `${progress}%` } as React.CSSProperties}
          aria-label={t("slider.aria")}
          title={t("slider.dragHint")}
        />
      </div>
      {/* Nomi dei giorni, ciascuno centrato nel suo tratto di barra; il
          giorno scelto è in evidenza. Sul telefono un giorno è ~43 px di
          barra: "gio 12" accanto a "Oggi" (che ha poche ore) si sovrapponeva
          (segnalato dall'autore 11/11), quindi sotto 768 px solo "gio". */}
      <div aria-hidden className="relative h-3.5 select-none text-micro text-ink-3">
        {segments.map(({ start, end, label, short }) =>
          label ? (
            <span
              key={start}
              className={`absolute top-0 -translate-x-1/2 whitespace-nowrap ${
                value >= start && value < end ? "font-semibold text-ink" : ""
              }`}
              style={{ left: at((start + end) / 2) }}
            >
              <span className="md:hidden">{short}</span>
              <span className="max-md:hidden">{label}</span>
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}
