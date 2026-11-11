"use client";

import { t } from "@/lib/i18n/t";

type Props = {
  hourOffset: number;
  onClick: () => void;
  /** "sm" dentro la pillola fluttuante, "md" nella scheda spot (tocco da 36px). */
  size?: "sm" | "md";
  className?: string;
};

/**
 * Bottone "Adesso" che riporta lo slider all'ora corrente (S4, 11/11).
 * Visibile solo con un'ora diversa da adesso: a 0 non avrebbe niente da fare.
 */
export function NowChip({ hourOffset, onClick, size = "md", className = "" }: Props) {
  if (hourOffset === 0) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("slider.backToNow")}
      title={t("slider.backToNow")}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-accent/50 bg-accent/10 font-medium text-accent transition-colors hover:bg-accent/20 ${
        size === "sm" ? "h-6 px-2 text-label" : "h-9 px-3 text-small"
      } ${className}`}
    >
      <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden>
        <path
          d="M3 8a5 5 0 1 0 1.5-3.6M3 2.5v2.4h2.4"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {t("slider.nowChip")}
    </button>
  );
}
