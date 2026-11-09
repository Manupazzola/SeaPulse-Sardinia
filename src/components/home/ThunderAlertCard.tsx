"use client";

import type { ThunderAlert } from "@/lib/engine/thunderstorm";
import { formatTimeLabel } from "@/lib/home/hourOffset";
import { t } from "@/lib/i18n/t";
import { cardClass } from "@/components/ui/Card";

/** Testo dell'avviso, orari in ora italiana; `hourOffset` = ora scelta sullo slider. */
export function thunderAlertText(alert: ThunderAlert, hourOffset: number): string {
  const what = t(alert.hail ? "thunder.whatHail" : "thunder.what");
  const from = formatTimeLabel(hourOffset + alert.fromOffset);
  // fine blocco = inizio dell'ora DOPO l'ultima con temporale
  const until = formatTimeLabel(hourOffset + alert.toOffset + 1);
  const single = alert.fromOffset === alert.toOffset;
  if (alert.kind === "now") return t(single ? "thunder.nowSingle" : "thunder.nowUntil", { what, until });
  return t(single ? "thunder.soonSingle" : "thunder.soonRange", { what, from, until });
}

/**
 * Riga dedicata sotto i semafori della scheda spot: un AVVISO, non un giudizio
 * (il semaforo non cambia). Ambra come "mare pesante", mai rosso, per non
 * confondersi col semaforo.
 */
export function ThunderAlertCard({ alert, hourOffset }: { alert: ThunderAlert; hourOffset: number }) {
  return (
    <section
      role="alert"
      className={cardClass("warning", "flex items-start gap-2.5 px-3 py-2.5")}
    >
      <span className="mt-0.5 shrink-0 text-risk-amber-ink" aria-hidden>
        <LightningIcon />
      </span>
      <div className="min-w-0">
        <p className="text-small font-semibold leading-snug text-ink">{thunderAlertText(alert, hourOffset)}</p>
        <p className="mt-0.5 text-caption leading-snug text-ink-2">
          {t("thunder.advice")}
        </p>
      </div>
    </section>
  );
}

export function LightningIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <path d="M9.2 1 3 9h4.1L6.3 15 13 6.6H8.8L9.2 1Z" />
    </svg>
  );
}
