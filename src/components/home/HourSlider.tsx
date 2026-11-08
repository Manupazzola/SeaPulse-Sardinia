"use client";

import { useEffect, useRef, useState } from "react";
import { dayStartOffsets, FORECAST_HOURS, formatHourLabel } from "@/lib/home/hourOffset";
import { t } from "@/lib/i18n/t";

type Props = {
  hourOffset: number;
  onChange: (hourOffset: number) => void;
  /** Avvisato a ogni apertura/chiusura: sul telefono la pagina nasconde
   *  legenda e bottone livelli mentre lo slider aperto ci passerebbe sopra. */
  onExpandedChange?: (expanded: boolean) => void;
};

const MIN = 0;
const MAX = FORECAST_HOURS;
export const HOUR_OFFSET_MIN = MIN;
export const HOUR_OFFSET_MAX = MAX;
/** Dopo tanto silenzio la pillola si richiude da sola: non deve restare
 * aperta a coprire la mappa se l'utente si dimentica di chiuderla. */
const AUTO_COLLAPSE_MS = 3500;

/**
 * "Dynamic island" dello slider orario: di norma una pillola compatta che
 * non ruba spazio alla mappa (richiesta esplicita dell'utente: non deve più
 * occupare tutta la parte inferiore dello schermo), che si espande
 * all'hover/tap per scorrere i 7 giorni e si richiude da sola dopo un po' di
 * inattività o al tap fuori.
 */
export function HourSlider({ hourOffset, onChange, onExpandedChange }: Props) {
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

  useEffect(() => {
    onExpandedChange?.(expanded);
  }, [expanded, onExpandedChange]);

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

  // Ultima ora chiesta, aggiornata subito: con più tocchi rapidi su − / +
  // il prop hourOffset non è ancora stato aggiornato dalla pagina, e ogni
  // tocco ripartirebbe dal valore vecchio (tre + davano +1).
  const latest = useRef(hourOffset);
  useEffect(() => {
    latest.current = hourOffset;
  }, [hourOffset]);

  const step = (delta: number) => {
    latest.current = Math.min(MAX, Math.max(MIN, latest.current + delta));
    onChange(latest.current);
    scheduleCollapse();
  };

  const progress = ((hourOffset - MIN) / (MAX - MIN)) * 100;

  return (
    <div ref={rootRef} className="mx-auto flex items-center justify-center">
      {/* − / + da chiuso: cerchi separati da 44px (minimo Apple per un tocco),
          staccati dalla pillola con uno spazio vuoto, così premendo + non si
          apre lo slider per sbaglio. All'apertura svaniscono e la pillola si
          allarga al loro posto. */}
      <SideStep label={t("common.hourPrev")} hidden={expanded} disabled={hourOffset <= MIN} onClick={() => step(-1)}>
        <MinusIcon />
      </SideStep>

      <div
        onMouseEnter={expand}
        onMouseLeave={() => expanded && scheduleCollapse()}
        className={`flex items-center overflow-hidden rounded-full border border-line bg-panel/92 shadow-[var(--sp-shadow-float)] backdrop-blur transition-[width] duration-300 ease-out motion-reduce:transition-none ${
          expanded ? "w-[min(92vw,400px)] gap-2 px-3 py-2" : "h-11 w-[128px] justify-center"
        }`}
      >
        {!expanded ? (
          <button
            type="button"
            onClick={expand}
            aria-label={t("slider.open")}
            className="flex h-full w-full items-center justify-center gap-1.5 text-small font-medium text-ink"
          >
            <ClockIcon />
            <span className="tabular">{formatHourLabel(hourOffset)}</span>
          </button>
        ) : (
          <>
            <StepButton label={t("common.hourPrev")} disabled={hourOffset <= MIN} onClick={() => step(-1)}>
              <ChevronLeft />
            </StepButton>

            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2 px-0.5">
                <span className="type-overline font-medium text-ink-3">{t("slider.forecast")}</span>
                <span className="tabular text-caption font-semibold text-ink">
                  {formatHourLabel(hourOffset)}
                  {hourOffset === 0 && <span className="pl-1 font-normal text-ink-3">{t("common.now")}</span>}
                </span>
              </div>
              {/* Tacche a ogni cambio di giorno: con 7 giorni un'ora è ~1,5px di
                  barra sul telefono, così si vede almeno dove inizia ogni giornata.
                  Posizione = centro del pallino (18px) a quell'ora. */}
              <div className="relative">
                {dayStartOffsets(MAX).map((h) => (
                  <span
                    key={h}
                    aria-hidden
                    className="pointer-events-none absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-ink-3/60"
                    style={{ left: `calc(9px + ${(h - MIN) / (MAX - MIN)} * (100% - 18px))` }}
                  />
                ))}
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
                  aria-label={t("slider.aria")}
                />
              </div>
            </div>

            <StepButton label={t("common.hourNext")} disabled={hourOffset >= MAX} onClick={() => step(1)}>
              <ChevronRight />
            </StepButton>
          </>
        )}
      </div>

      <SideStep label={t("common.hourNext")} hidden={expanded} disabled={hourOffset >= MAX} onClick={() => step(1)}>
        <PlusIcon />
      </SideStep>
    </div>
  );
}

/** Cerchio − / + accanto alla pillola chiusa; da aperta si stringe a zero e svanisce. */
function SideStep({
  label,
  hidden,
  disabled,
  onClick,
  children,
}: {
  label: string;
  hidden: boolean;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`flex justify-center transition-[width,margin,opacity,scale] duration-300 ease-out motion-reduce:transition-none ${
        hidden ? "pointer-events-none mx-0 w-0 scale-75 opacity-0" : "mx-2.5 w-11 scale-100 opacity-100"
      }`}
    >
      <button
        type="button"
        aria-label={label}
        aria-hidden={hidden || undefined}
        tabIndex={hidden ? -1 : undefined}
        onClick={onClick}
        disabled={disabled}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-panel/92 text-ink shadow-[var(--sp-shadow-float)] backdrop-blur transition-colors hover:bg-card-2 disabled:text-ink-3 disabled:opacity-50"
      >
        {children}
      </button>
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

function MinusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M3.5 8h9" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M3.5 8h9M8 3.5v9" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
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
