"use client";

import type { ThunderAlert } from "@/lib/engine/thunderstorm";
import { formatTimeLabel } from "@/lib/home/hourOffset";

/** Testo dell'avviso, orari in ora italiana; `hourOffset` = ora scelta sullo slider. */
export function thunderAlertText(alert: ThunderAlert, hourOffset: number): string {
  const what = alert.hail ? "Temporale con grandine" : "Temporale";
  const from = formatTimeLabel(hourOffset + alert.fromOffset);
  // fine blocco = inizio dell'ora DOPO l'ultima con temporale
  const until = formatTimeLabel(hourOffset + alert.toOffset + 1);
  const single = alert.fromOffset === alert.toOffset;
  if (alert.kind === "now") return single ? `${what} previsto a quest'ora` : `${what} previsto fino alle ${until}`;
  return single ? `${what} in arrivo alle ${from}` : `${what} in arrivo: ${from}–${until}`;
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
      className="flex items-start gap-2.5 rounded-xl border border-risk-amber/40 bg-risk-amber/10 px-3 py-2.5"
    >
      <span className="mt-0.5 shrink-0 text-risk-amber" aria-hidden>
        <LightningIcon />
      </span>
      <div className="min-w-0">
        <p className="text-[13px] font-semibold leading-snug text-ink">{thunderAlertText(alert, hourOffset)}</p>
        <p className="mt-0.5 text-[12px] leading-snug text-ink-2">
          In acqua sei il punto più alto: esci ai primi tuoni.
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
