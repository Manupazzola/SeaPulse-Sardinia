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
    <div role="tablist" aria-label="Sport" className="flex gap-2 px-4 pb-3">
      {OPTIONS.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(opt.value)}
            className={`flex-1 rounded-full py-2 text-sm font-medium transition-colors ${
              selected ? "bg-neutral-900 text-white" : "bg-neutral-100 text-neutral-700"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
