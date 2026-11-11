"use client";

import { formatHourLabel } from "@/lib/home/hourOffset";
import { HOUR_OFFSET_MAX, HOUR_OFFSET_MIN, HourRange } from "./HourRange";
import { NowChip } from "./NowChip";
import { t } from "@/lib/i18n/t";

type Props = {
  hourOffset: number;
  onStep: (delta: number) => void;
  /** Salto diretto a un'ora (barra trascinabile e bottone "Adesso"). */
  onChange: (hourOffset: number) => void;
  className?: string;
};

/**
 * Comando dell'ora dentro le schede, solo su telefono: lì la pillola
 * fluttuante dello slider coprirebbe i dati (page.tsx la nasconde).
 * Riga "( − )  Oggi 21:00 [Adesso]  ( + )" e sotto la stessa barra dei
 * 7 giorni della pillola (S4, 11/11: prima c'erano solo − e +, e andare a
 * domani voleva dire 24 tocchi). Tasti da 44px (minimo Apple per un tocco).
 */
export function HourStepper({ hourOffset, onStep, onChange, className = "" }: Props) {
  return (
    <div className={className}>
      <div className="flex items-center justify-between">
        <StepButton label={t("common.hourPrev")} disabled={hourOffset <= HOUR_OFFSET_MIN} onClick={() => onStep(-1)}>
          <path d="M3.5 8h9" />
        </StepButton>
        <span className="flex min-w-0 items-center justify-center gap-2">
          <span className="tabular text-body font-semibold text-ink">
            {formatHourLabel(hourOffset)}
            {hourOffset === 0 && <span className="pl-1.5 font-normal text-ink-3">{t("common.now")}</span>}
          </span>
          <NowChip hourOffset={hourOffset} onClick={() => onChange(0)} size="sm" />
        </span>
        <StepButton label={t("common.hourNext")} disabled={hourOffset >= HOUR_OFFSET_MAX} onClick={() => onStep(1)}>
          <path d="M3.5 8h9M8 3.5v9" />
        </StepButton>
      </div>
      <HourRange value={hourOffset} onChange={onChange} className="mt-1 px-1.5" />
    </div>
  );
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-panel text-ink transition-colors hover:bg-card-2 disabled:text-ink-3 disabled:opacity-50"
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        aria-hidden
      >
        {children}
      </svg>
    </button>
  );
}
