"use client";

import { formatHourLabel } from "@/lib/home/hourOffset";
import { HOUR_OFFSET_MAX, HOUR_OFFSET_MIN } from "./HourSlider";
import { t } from "@/lib/i18n/t";

type Props = {
  hourOffset: number;
  onStep: (delta: number) => void;
  className?: string;
};

/**
 * Riga "( − )  Oggi 21:00  ( + )" dentro le schede, solo su telefono: lì la
 * pillola fluttuante dello slider coprirebbe i dati (page.tsx la nasconde).
 * Tasti da 44px (minimo Apple per un tocco), stesso stile dello slider chiuso.
 */
export function HourStepper({ hourOffset, onStep, className = "" }: Props) {
  return (
    <div className={`flex items-center justify-between ${className}`}>
      <StepButton label={t("common.hourPrev")} disabled={hourOffset <= HOUR_OFFSET_MIN} onClick={() => onStep(-1)}>
        <path d="M3.5 8h9" />
      </StepButton>
      <span className="tabular text-body font-semibold text-ink">
        {formatHourLabel(hourOffset)}
        {hourOffset === 0 && <span className="pl-1.5 font-normal text-ink-3">{t("common.now")}</span>}
      </span>
      <StepButton label={t("common.hourNext")} disabled={hourOffset >= HOUR_OFFSET_MAX} onClick={() => onStep(1)}>
        <path d="M3.5 8h9M8 3.5v9" />
      </StepButton>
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
