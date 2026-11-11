"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { isFeatureUnlocked } from "@/lib/home/featureGates";
import type { ZoneMode } from "./MapView";
import { t, type MessageKey } from "@/lib/i18n/t";

type Props = {
  mode: ZoneMode;
  onChange: (mode: ZoneMode) => void;
  /** Utente con account: senza, il livello nuvole/pioggia propone il login. */
  loggedIn: boolean;
  onLoginRequest: () => void;
  /** Contenuto sopra il bottone (es. legenda nuvole), nascosto a menu aperto
   *  così le voci non ci finiscono sopra mescolandosi. */
  above?: ReactNode;
};

/** Sfasamento tra una voce e l'altra, in apertura e in chiusura. */
const STAGGER_MS = 40;
const OPEN_MS = 200;
const CLOSE_ITEM_MS = 160;
/** Fine dell'intera chiusura (ultima voce compresa): la scelta si applica dopo. */
const CLOSE_MS = CLOSE_ITEM_MS + STAGGER_MS * 2;

const OPTIONS: {
  mode: ZoneMode;
  label: MessageKey;
  Icon: () => React.JSX.Element;
}[] = [
  { mode: "wind", label: "map.layer.wind", Icon: WindIcon },
  { mode: "wave", label: "map.layer.wave", Icon: WaveIcon },
  { mode: "cloud", label: "map.layer.cloud", Icon: CloudIcon },
  { mode: "rain", label: "map.layer.rain", Icon: RainIcon },
];

/** Nuvole e pioggia: i due livelli del cielo, solo per i registrati (`cloudsRain`). */
export const isSkyMode = (mode: ZoneMode) => mode === "cloud" || mode === "rain";
const isLocked = (mode: ZoneMode, loggedIn: boolean) => isSkyMode(mode) && !isFeatureUnlocked("cloudsRain", loggedIn);

/**
 * Selettore del livello mappa (vento / mare / nuvole / pioggia): bottone
 * "livelli" compatto (36px, stesso trattamento di ThemeToggle — una pillola
 * larga finiva sopra lo slider orario sui telefoni) che apre verso l'alto
 * un menu verticale animato con le quattro voci. Si chiude scegliendo, toccando
 * fuori o con Esc.
 */
export function ZoneModeToggle({ mode, onChange, loggedIn, onLoginRequest, above }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const pendingChange = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = OPTIONS.find((o) => o.mode === mode)!;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(
    () => () => {
      if (pendingChange.current) clearTimeout(pendingChange.current);
    },
    [],
  );

  // Il cambio di livello costa (la mappa ricrea i marker o disegna
  // l'immagine nuvole sul thread principale): fatto nello stesso istante
  // della chiusura faceva scattare l'animazione (segnalato dall'utente).
  // Si chiude prima il menu e si applica la scelta a animazione finita.
  const choose = (m: ZoneMode) => {
    setOpen(false);
    if (m === mode) return;
    if (isLocked(m, loggedIn)) {
      pendingChange.current = setTimeout(onLoginRequest, CLOSE_MS);
      return;
    }
    if (pendingChange.current) clearTimeout(pendingChange.current);
    pendingChange.current = setTimeout(() => onChange(m), CLOSE_MS);
  };

  return (
    <div ref={rootRef} className="flex flex-col items-start gap-2">
      {/* La legenda resta nel layout e sfuma soltanto: se sparisse e
          ricomparisse spostarebbe il menu a metà animazione. */}
      {above && (
        <div
          aria-hidden={open}
          // Telefono: 12px in più sopra il bottone, perché la riga − ora + dello
          // slider (larga ~230px) arriva sotto la legenda (misurato su iPhone 13).
          className={`transition-opacity duration-200 motion-reduce:transition-none max-md:mb-3 ${open ? "pointer-events-none opacity-0" : "opacity-100"}`}
        >
          {above}
        </div>
      )}
      <div className="relative">
        <div
          role="menu"
          aria-label={t("map.layer.menu")}
          aria-hidden={!open}
          inert={!open}
          className="absolute bottom-full left-0 z-10 mb-2 flex flex-col gap-1.5"
        >
          {OPTIONS.map(({ mode: m, label, Icon }, i) => {
            const active = m === mode;
            return (
              <button
                key={m}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => choose(m)}
                // Apertura: salgono una dopo l'altra dal basso (la più vicina
                // al bottone per prima). Chiusura speculare: scende prima la
                // più in alto. Chiudere tutte insieme di colpo, mentre
                // l'apertura era sfalsata, dava un'impressione di scatto.
                style={{
                  transitionDelay: `${(open ? OPTIONS.length - 1 - i : i) * STAGGER_MS}ms`,
                  transitionDuration: `${open ? OPEN_MS : CLOSE_ITEM_MS}ms`,
                  transitionTimingFunction: open ? "cubic-bezier(0.2, 0.8, 0.2, 1)" : "cubic-bezier(0.4, 0, 1, 1)",
                }}
                className={`flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border px-2.5 text-small font-medium shadow-[var(--sp-shadow-float)] transition-[opacity,transform] will-change-[opacity,transform] motion-reduce:transition-none ${
                  open
                    ? "translate-y-0 opacity-100"
                    : "pointer-events-none translate-y-2 opacity-0"
                } ${
                  active
                    ? "border-accent bg-accent text-on-accent"
                    : "border-line bg-panel/95 text-ink-2 hover:text-ink"
                }`}
              >
                <Icon />
                {t(label)}
                {isLocked(m, loggedIn) && (
                  <span className="text-label text-ink-3">{t("map.layer.loginHint")}</span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          title={t("map.layer.current", { layer: t(current.label) })}
          aria-label={t("map.layer.currentAction", { layer: t(current.label) })}
          className={`flex h-9 w-9 items-center justify-center rounded-lg border shadow-[var(--sp-shadow-float)] backdrop-blur transition-colors ${
            open
              ? "border-accent bg-panel text-accent"
              : "border-line bg-panel/90 text-ink-2 hover:text-ink"
          }`}
        >
          <LayersIcon />
        </button>
      </div>
    </div>
  );
}

function LayersIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M8 2 14 5.2 8 8.4 2 5.2 8 2Z"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        d="M2 8.1 8 11.3 14 8.1"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M2 10.9 8 14.1 14 10.9"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function WindIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M2 5.5h8a2 2 0 1 0-2-2M2 8.5h11a2 2 0 1 1-2 2M2 11.5h6a1.5 1.5 0 1 1-1.5 1.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function WaveIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M1.5 6.5c1.2-1.4 2.4-1.4 3.6 0s2.4 1.4 3.6 0 2.4-1.4 3.6 0 2.4 1.4 3.6 0M1.5 11c1.2-1.4 2.4-1.4 3.6 0s2.4 1.4 3.6 0 2.4-1.4 3.6 0 2.4 1.4 3.6 0"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CloudIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M4.5 12h7a2.5 2.5 0 0 0 .3-4.98A3.5 3.5 0 0 0 5 7.6 2.2 2.2 0 0 0 4.5 12Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RainIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M8 2.5c2.2 2.6 3.5 4.5 3.5 6.3a3.5 3.5 0 0 1-7 0c0-1.8 1.3-3.7 3.5-6.3Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}
