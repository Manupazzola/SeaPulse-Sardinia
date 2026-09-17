"use client";

import { formatHourLabel } from "@/lib/home/hourOffset";

type Props = {
  hourOffset: number;
  onChange: (hourOffset: number) => void;
};

const MIN = 0;
const MAX = 72;

export function HourSlider({ hourOffset, onChange }: Props) {
  const step = (delta: number) => onChange(Math.min(MAX, Math.max(MIN, hourOffset + delta)));
  const progress = ((hourOffset - MIN) / (MAX - MIN)) * 100;

  return (
    <div className="px-4 pt-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">
          Previsione
        </span>
        <span className="flex items-baseline gap-2">
          <span className="tabular text-[15px] font-semibold leading-none text-ink">
            {formatHourLabel(hourOffset)}
          </span>
          <span className="tabular text-[11px] leading-none text-accent-soft">
            {hourOffset === 0 ? "adesso" : `+${hourOffset}h`}
          </span>
        </span>
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        <StepButton label="Ora precedente" disabled={hourOffset <= MIN} onClick={() => step(-1)}>
          <ChevronLeft />
        </StepButton>

        <input
          type="range"
          min={MIN}
          max={MAX}
          step={1}
          value={hourOffset}
          onChange={(e) => onChange(Number(e.target.value))}
          className="sp-range flex-1"
          style={{ "--sp-progress": `${progress}%` } as React.CSSProperties}
          aria-label="Ora della previsione"
        />

        <StepButton label="Ora successiva" disabled={hourOffset >= MAX} onClick={() => step(1)}>
          <ChevronRight />
        </StepButton>
      </div>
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
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-card-2 hover:text-ink disabled:opacity-25 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

function ChevronLeft() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M10 3.5 5.5 8l4.5 4.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M6 3.5 10.5 8 6 12.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
