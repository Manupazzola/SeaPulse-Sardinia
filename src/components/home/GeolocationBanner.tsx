"use client";

type Props = {
  onAllow: () => void;
  onDismiss: () => void;
};

export function GeolocationBanner({ onAllow, onDismiss }: Props) {
  return (
    <div className="absolute top-3 left-3 right-3 z-10 rounded-xl bg-white/95 backdrop-blur px-4 py-3 shadow-lg flex items-center gap-3">
      <p className="text-sm text-neutral-700 flex-1">
        Ti mostriamo il meteo-mare più vicino a te: possiamo usare la tua posizione per centrare la
        mappa sul tuo tratto di costa?
      </p>
      <div className="flex gap-2 shrink-0">
        <button
          type="button"
          onClick={onDismiss}
          className="text-sm px-3 py-1.5 rounded-full text-neutral-600"
        >
          No grazie
        </button>
        <button
          type="button"
          onClick={onAllow}
          className="text-sm px-3 py-1.5 rounded-full bg-neutral-900 text-white"
        >
          Consenti
        </button>
      </div>
    </div>
  );
}
