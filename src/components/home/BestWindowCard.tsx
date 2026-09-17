"use client";

import type { BestWindowState } from "@/lib/home/useBestWindow";
import { formatHourLabel } from "@/lib/home/hourOffset";

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}min`;
  return m === 0 ? `${h}h` : `${h}h ${m}min`;
}

export function BestWindowCard({ state }: { state: BestWindowState }) {
  if (state.loading) {
    return (
      <div className="rounded-xl border border-ocean-700 bg-ocean-800/70 px-3 py-2.5 text-[12px] text-haze">
        Cerco la finestra migliore…
      </div>
    );
  }
  if (state.error) {
    return null; // non blocca il resto della scheda per un dato accessorio
  }
  if (state.windows.length === 0) {
    return (
      <div className="rounded-xl border border-ocean-700 bg-ocean-800/70 px-3 py-2.5 text-[12px] text-haze">
        Nessuna finestra ideale nelle prossime 72h.
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-xl border border-cyan-600/50 bg-cyan-500/[0.07]">
      <h3 className="flex items-center gap-1.5 px-3 pt-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-300">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
          <circle cx="6" cy="6" r="4.75" stroke="currentColor" strokeWidth="1.3" />
          <path d="M6 3.4V6l1.8 1.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
        Finestre migliori
      </h3>

      <ul className="mt-1.5 divide-y divide-cyan-600/20">
        {state.windows.map((w) => (
          <li key={w.startHourOffset} className="flex items-baseline gap-2 px-3 py-1.5">
            <span className="tabular flex-1 text-[13px] font-semibold text-foam">
              {formatHourLabel(w.startHourOffset)}
              <span className="px-1 text-haze">→</span>
              {formatHourLabel(w.endHourOffset)}
            </span>
            <span className="tabular text-[11px] text-mist">{formatDuration(w.durationMinutes)}</span>
            {w.daylight === "partial" && (
              <span className="text-[11px] text-haze" title="In parte fuori dalle ore di luce">
                ☾
              </span>
            )}
            {w.trend && w.trend !== "stabile" && (
              <span
                className={`text-[11px] ${w.trend === "crescita" ? "text-cyan-300" : "text-haze"}`}
                aria-label={w.trend === "crescita" ? "onda in crescita" : "onda in calo"}
              >
                {w.trend === "crescita" ? "↑" : "↓"}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
