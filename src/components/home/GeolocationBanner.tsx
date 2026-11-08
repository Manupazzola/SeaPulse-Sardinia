"use client";

import { t } from "@/lib/i18n/t";
import { Button } from "@/components/ui/Button";

type Props = {
  onAllow: () => void;
  onDismiss: () => void;
};

export function GeolocationBanner({ onAllow, onDismiss }: Props) {
  return (
    <div className="absolute left-16 right-3 top-3 z-10 flex items-start gap-3 rounded-xl border border-line bg-panel/92 px-4 py-3 shadow-[0_8px_28px_rgb(0_0_0/0.45)] backdrop-blur lg:left-3 lg:max-w-sm">
      <span className="mt-0.5 shrink-0 text-accent-soft" aria-hidden>
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <path
            d="M9 16.5S14.25 11.7 14.25 7.5a5.25 5.25 0 1 0-10.5 0C3.75 11.7 9 16.5 9 16.5Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="9" cy="7.4" r="1.9" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </span>

      <div className="flex-1">
        <p className="text-small leading-snug text-ink-2">{t("geo.question")}</p>
        <div className="mt-2.5 flex gap-2">
          <Button size="sm" onClick={onAllow}>
            {t("geo.allow")}
          </Button>
          <Button size="sm" variant="quiet" onClick={onDismiss}>
            {t("geo.dismiss")}
          </Button>
        </div>
      </div>
    </div>
  );
}
