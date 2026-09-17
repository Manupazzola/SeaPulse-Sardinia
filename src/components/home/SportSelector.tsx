"use client";

import type { SportFilter } from "@/lib/home/sportFilter";

// SUP rimosso: sulla mappa è identico a Kayak (stesse zone, stesse soglie).
const OPTIONS: { value: SportFilter; label: string }[] = [
  { value: "surf", label: "Surf" },
  { value: "kayak", label: "Kayak" },
];

type Props = {
  value: SportFilter;
  onChange: (sport: SportFilter) => void;
};

export function SportSelector({ value, onChange }: Props) {
  return (
    <div
      role="tablist"
      aria-label="Sport"
      className="mx-4 mt-3 mb-3 flex gap-1 rounded-xl border border-line bg-surface/60 p-1"
    >
      {OPTIONS.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(opt.value)}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors ${
              selected
                ? "bg-data text-on-accent"
                : "text-ink-2 hover:bg-card-2 hover:text-ink"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
