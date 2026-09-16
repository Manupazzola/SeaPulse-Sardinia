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

  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <button
        type="button"
        aria-label="Ora precedente"
        onClick={() => step(-1)}
        disabled={hourOffset <= MIN}
        className="text-lg leading-none px-2 py-1 disabled:opacity-30"
      >
        ◀
      </button>

      <div className="flex-1 flex flex-col gap-1">
        <input
          type="range"
          min={MIN}
          max={MAX}
          step={1}
          value={hourOffset}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full"
          aria-label="Ora della previsione"
        />
        <span className="text-xs text-center text-neutral-500">{formatHourLabel(hourOffset)}</span>
      </div>

      <button
        type="button"
        aria-label="Ora successiva"
        onClick={() => step(1)}
        disabled={hourOffset >= MAX}
        className="text-lg leading-none px-2 py-1 disabled:opacity-30"
      >
        ▶
      </button>
    </div>
  );
}
