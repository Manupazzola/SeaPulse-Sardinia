"use client";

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
        <p className="text-[13px] leading-snug text-ink-2">
          Possiamo usare la tua posizione per centrare la mappa sul tuo tratto di costa?
        </p>
        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={onAllow}
            className="rounded-lg bg-accent px-3 py-1.5 text-[13px] font-semibold text-on-accent transition-colors hover:bg-accent-hover"
          >
            Consenti
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg px-3 py-1.5 text-[13px] text-ink-3 transition-colors hover:text-ink-2"
          >
            No grazie
          </button>
        </div>
      </div>
    </div>
  );
}
