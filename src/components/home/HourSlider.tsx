"use client";

import { useEffect, useRef, useState } from "react";
import { formatHourLabel } from "@/lib/home/hourOffset";

type Props = {
  hourOffset: number;
  onChange: (hourOffset: number) => void;
};

const MIN = 0;
const MAX = 72;
/** Dopo tanto silenzio la pillola si richiude da sola: non deve restare
 * aperta a coprire la mappa se l'utente si dimentica di chiuderla. */
const AUTO_COLLAPSE_MS = 3500;

/**
 * "Dynamic island" dello slider orario: di norma una pillola compatta che
 * non ruba spazio alla mappa (richiesta esplicita dell'utente: non deve più
 * occupare tutta la parte inferiore dello schermo), che si espande
 * all'hover/tap per scorrere le 0-72h e si richiude da sola dopo un po' di
 * inattività o al tap fuori.
 */
export function HourSlider({ hourOffset, onChange }: Props) {
  const [expanded, setExpanded] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const collapseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleCollapse = () => {
    if (collapseTimer.current) clearTimeout(collapseTimer.current);
    collapseTimer.current = setTimeout(() => setExpanded(false), AUTO_COLLAPSE_MS);
  };

  const expand = () => {
    setExpanded(true);
    scheduleCollapse();
  };

  useEffect(() => {
    return () => {
      if (collapseTimer.current) clearTimeout(collapseTimer.current);
    };
  }, []);

  // Tap/click fuori dalla pillola mentre è aperta: richiude subito, come un
  // qualsiasi popover — altrimenti resta espansa finché non scade il timer.
  useEffect(() => {
    if (!expanded) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [expanded]);

  const step = (delta: number) => {
    onChange(Math.min(MAX, Math.max(MIN, hourOffset + delta)));
    scheduleCollapse();
  };

  const progress = ((hourOffset - MIN) / (MAX - MIN)) * 100;

  return (
    <div
      ref={rootRef}
      onMouseEnter={expand}
      onMouseLeave={() => expanded && scheduleCollapse()}
      className={`mx-auto flex items-center overflow-hidden rounded-full border border-line bg-panel/92 shadow-[var(--sp-shadow-float)] backdrop-blur transition-[width] duration-300 ease-out ${
        expanded ? "w-[min(92vw,400px)] gap-2 px-3 py-2" : "w-[178px] justify-center px-4 py-2.5"
      }`}
    >
      {!expanded ? (
        <button
          type="button"
          onClick={expand}
          className="flex items-center gap-1.5 text-[13px] font-medium text-ink"
        >
          <ClockIcon />
          <span className="tabular">{formatHourLabel(hourOffset)}</span>
          <span className="text-ink-3">{hourOffset === 0 ? "adesso" : `+${hourOffset}h`}</span>
        </button>
      ) : (
        <>
          <StepButton label="Ora precedente" disabled={hourOffset <= MIN} onClick={() => step(-1)}>
            <ChevronLeft />
          </StepButton>

          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2 px-0.5">
              <span className="text-[9px] font-medium uppercase tracking-[0.14em] text-ink-3">
                Previsione
              </span>
              <span className="tabular text-[12px] font-semibold text-ink">
                {formatHourLabel(hourOffset)}
                <span className="pl-1 font-normal text-ink-3">
                  {hourOffset === 0 ? "adesso" : `+${hourOffset}h`}
                </span>
              </span>
            </div>
            <input
              type="range"
              min={MIN}
              max={MAX}
              step={1}
              value={hourOffset}
              onChange={(e) => {
                onChange(Number(e.target.value));
                scheduleCollapse();
              }}
              onPointerDown={expand}
              className="sp-range w-full"
              style={{ "--sp-progress": `${progress}%` } as React.CSSProperties}
              aria-label="Ora della previsione"
            />
          </div>

          <StepButton label="Ora successiva" disabled={hourOffset >= MAX} onClick={() => step(1)}>
            <ChevronRight />
          </StepButton>
        </>
      )}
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
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-card-2 hover:text-ink disabled:opacity-25 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

function ClockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden className="text-ink-3">
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 4.5V8l2.6 1.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function ChevronLeft() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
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
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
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
