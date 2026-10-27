"use client";

import type { BestWindowState } from "@/lib/home/useBestWindow";
import { formatClock, formatHourLabel } from "@/lib/home/hourOffset";
import type { BestWindowSummary } from "@/lib/home/bestWindowSummary";
import { SURF_LEVEL_LABEL, SURF_LEVELS } from "@/lib/home/surfLevel";
import { useInfoTip } from "./InfoTip";

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}min`;
  return m === 0 ? `${h}h` : `${h}h ${m}min`;
}

export function BestWindowCard({ state }: { state: BestWindowState }) {
  const finestreInfo = useInfoTip("finestre");
  if (state.loading) {
    return (
      <div className="rounded-xl border border-line bg-card/70 px-3 py-2.5 text-[12px] text-ink-3">
        Cerco la finestra migliore…
      </div>
    );
  }
  if (state.error) {
    return null; // non blocca il resto della scheda per un dato accessorio
  }
  if (SURF_LEVELS.every((level) => state.windows[level].length === 0)) {
    return (
      <div className="rounded-xl border border-line bg-card/70 px-3 py-2.5 text-[12px] text-ink-3">
        Nessuna finestra ideale nei prossimi 7 giorni.
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-xl border border-accent/50 bg-accent/[0.07]">
      <h3 className="flex items-center gap-1.5 px-3 pt-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-accent-soft">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
          <circle cx="6" cy="6" r="4.75" stroke="currentColor" strokeWidth="1.3" />
          <path d="M6 3.4V6l1.8 1.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
        Finestre migliori
        {finestreInfo.button}
      </h3>
      {finestreInfo.panel && <div className="px-3">{finestreInfo.panel}</div>}

      {/* Una sezione per livello: le soglie sono diverse, quindi anche le finestre. */}
      <div className="mt-1 pb-1">
        {SURF_LEVELS.map((level) => (
          <div key={level} className="px-3 pt-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-3">
              {SURF_LEVEL_LABEL[level]}
            </span>
            {state.windows[level].length === 0 ? (
              <p className="py-1 text-[12px] text-ink-3">Nessuna finestra ideale nei prossimi 7 giorni.</p>
            ) : (
              <ul className="divide-y divide-accent/20">
                {state.windows[level].map((w) => (
                  <WindowRow key={w.startHourOffset} window={w} />
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function WindowRow({ window: w }: { window: BestWindowSummary }) {
  const lightNote = [
    w.lightFromMs !== null ? `luce dalle ${formatClock(w.lightFromMs)}` : null,
    w.lightUntilMs !== null ? `luce fino alle ${formatClock(w.lightUntilMs)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="py-1.5">
      <div className="flex items-baseline gap-2">
        <span className="tabular flex-1 text-[13px] font-semibold text-ink">
          {formatHourLabel(w.startHourOffset)}
          <span className="px-1 text-ink-3">→</span>
          {formatHourLabel(w.endHourOffset)}
        </span>
        <span className="tabular text-[11px] text-ink-2">{formatDuration(w.durationMinutes)}</span>
        {w.daylight === "partial" && (
          <span className="text-[11px] text-ink-3" title="In parte fuori dalle ore di luce">
            ☾
          </span>
        )}
        {w.trend && w.trend !== "stabile" && (
          <span
            className={`text-[11px] ${w.trend === "crescita" ? "text-accent-soft" : "text-ink-3"}`}
            aria-label={w.trend === "crescita" ? "onda in crescita" : "onda in calo"}
          >
            {w.trend === "crescita" ? "↑" : "↓"}
          </span>
        )}
      </div>
      {w.sunriseMs !== null && w.sunsetMs !== null && (
        <p className="tabular mt-0.5 text-[11px] text-ink-3">
          Alba {formatClock(w.sunriseMs)} · Tramonto {formatClock(w.sunsetMs)}
          {lightNote && <span className="text-ink-2"> · {lightNote}</span>}
        </p>
      )}
    </li>
  );
}
