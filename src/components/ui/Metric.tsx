"use client";

import { useInfoTip } from "@/components/home/InfoTip";
import type { GlossaryKey } from "@/lib/home/glossary";
import { t } from "@/lib/i18n/t";

/**
 * Tile dato: etichetta → valore → unità → contesto, con il valore come unico
 * elemento "forte" (scala `value`). Il valore resta sempre in inchiostro
 * neutro; un eventuale allarme vive nel contesto, con glifo + parola (mai
 * colore da solo).
 */
export function Metric({
  label,
  value,
  unit,
  context,
  alert = false,
  info,
}: {
  label: string;
  value: string;
  unit: string;
  context?: string;
  alert?: boolean;
  /** Termine del glossario: aggiunge il pulsante "i" accanto all'etichetta. */
  info?: GlossaryKey;
}) {
  // hook sempre chiamato (regole degli hook), mostrato solo se c'è `info`
  const tip = useInfoTip(info ?? "onda");
  return (
    <div className="bg-card px-3 py-2">
      <span className="flex items-center gap-1.5 type-overline font-medium text-ink-3">
        {label}
        {info && tip.button}
      </span>
      <span className="mt-1 flex items-baseline gap-1">
        {/* "—" = dato mancante: lo dice anche al lettore di schermo e al passaggio del mouse */}
        <span
          className="text-value font-semibold text-ink"
          {...(value === "—" ? { "aria-label": t("common.noData"), title: t("common.noData") } : {})}
        >
          {value}
        </span>
        <span className="text-small leading-none text-ink-2">{unit}</span>
      </span>
      {context && (
        <span className={`mt-1 block truncate text-label ${alert ? "text-risk-amber-ink" : "text-ink-3"}`}>
          {alert ? `⚠ ${context}` : context}
        </span>
      )}
      {info && tip.panel}
    </div>
  );
}
