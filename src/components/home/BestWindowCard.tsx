"use client";

import type { BestWindowState } from "@/lib/home/useBestWindow";
import { formatHourLabel } from "@/lib/home/hourOffset";

const TREND_ARROW: Record<"crescita" | "calo" | "stabile", string> = {
  crescita: "↑",
  calo: "↓",
  stabile: "→",
};

export function BestWindowCard({ state }: { state: BestWindowState }) {
  if (state.loading) {
    return <p className="text-sm text-neutral-400">Cerco la finestra migliore…</p>;
  }
  if (state.error) {
    return null; // non blocca il resto della scheda per un dato accessorio
  }
  if (state.windows.length === 0) {
    return (
      <div className="rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-500">
        Nessuna finestra ideale nelle prossime 72h.
      </div>
    );
  }

  return (
    <div className="rounded-lg bg-emerald-50 px-3 py-2 flex flex-col gap-1.5">
      <span className="text-xs font-medium text-emerald-700">Finestre migliori</span>
      {state.windows.map((w) => (
        <div key={w.startHourOffset} className="flex items-center justify-between text-sm">
          <span>
            {formatHourLabel(w.startHourOffset)} – {formatHourLabel(w.endHourOffset)}
          </span>
          <span className="flex items-center gap-1 text-neutral-500 text-xs">
            {w.daylight === "partial" && <span title="Parzialmente fuori dalle ore di luce">☾</span>}
            {w.trend && w.trend !== "stabile" && <span>{TREND_ARROW[w.trend]}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}
