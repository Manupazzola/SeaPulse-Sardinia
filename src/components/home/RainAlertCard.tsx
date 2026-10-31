"use client";

import type { RainAlert } from "@/lib/engine/heavyRain";
import { formatTimeLabel } from "@/lib/home/hourOffset";
import { t } from "@/lib/i18n/t";

/** Testo dell'avviso, orari in ora italiana; `hourOffset` = ora scelta sullo slider. */
export function rainAlertText(alert: RainAlert, hourOffset: number): string {
  const what = t(alert.level === "very-heavy" ? "rain.whatVeryHeavy" : alert.level === "heavy" ? "rain.whatHeavy" : "rain.what");
  const from = formatTimeLabel(hourOffset + alert.fromOffset);
  const until = formatTimeLabel(hourOffset + alert.toOffset + 1);
  const single = alert.fromOffset === alert.toOffset;
  if (alert.kind === "now") return t(single ? "rain.nowSingle" : "rain.nowUntil", { what, until });
  return t(single ? "rain.soonSingle" : "rain.soonRange", { what, from, until });
}

/**
 * Sotto i semafori, come ThunderAlertCard: non cambia il semaforo. Forte/intensa:
 * avviso ambra (mai rosso), aperto a tutti. "light" (qualsiasi pioggia): solo un
 * consiglio neutro, per i registrati.
 */
export function RainAlertCard({ alert, hourOffset }: { alert: RainAlert; hourOffset: number }) {
  const light = alert.level === "light";
  return (
    <section
      role={light ? "note" : "alert"}
      className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 ${
        light ? "border-line bg-card/70" : "border-risk-amber/40 bg-risk-amber/10"
      }`}
    >
      <span className={`mt-0.5 shrink-0 ${light ? "text-ink-2" : "text-risk-amber"}`} aria-hidden>
        <RainIcon />
      </span>
      <div className="min-w-0">
        <p className="text-[13px] font-semibold leading-snug text-ink">{rainAlertText(alert, hourOffset)}</p>
      </div>
    </section>
  );
}

function RainIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M4.5 10h7a2.5 2.5 0 0 0 .3-4.98A3.5 3.5 0 0 0 5 5.6 2.2 2.2 0 0 0 4.5 10Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M6 12l-.6 1.6M9 12l-.6 1.6M12 12l-.6 1.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
