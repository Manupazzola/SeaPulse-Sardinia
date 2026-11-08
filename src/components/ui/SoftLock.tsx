"use client";

import type { ReactNode } from "react";
import { isFeatureUnlocked, type GatedFeature } from "@/lib/home/featureGates";
import { t, type MessageKey } from "@/lib/i18n/t";
import { Button } from "./Button";

/**
 * Testi del lucchetto per ogni funzione dietro login: aggiungere un
 * interruttore in `featureGates.ts` obbliga (errore di tipo) a scriverli.
 */
const LOCK_TEXT: Record<GatedFeature, { title: MessageKey; body: MessageKey }> = {
  cloudsRain: { title: "lock.cloudsRain.title", body: "lock.cloudsRain.body" },
};

/**
 * "Lucchetto morbido" (design S2, pensato per la Fase 4): al posto di una
 * funzione per registrati, l'ospite vede che esiste, cosa gli serve per
 * vederla e un bottone per accedere, invece di un buco senza spiegazioni.
 *
 * - Accetta solo le funzioni di `featureGates.ts`, dove per regola non
 *   stanno mai semafori, temporali, avvisi né la previsione a 7 giorni: la
 *   sicurezza non si chiude mai.
 * - Non mostra nessun dato, nemmeno sfocato: niente valori finti né veri
 *   nascosti nella pagina (mai un dato falso spacciato per vero).
 * - Il colore è l'accento dell'app, mai i colori del semaforo.
 */
export function SoftLock({
  feature,
  loggedIn,
  onUnlock,
  className = "",
  children,
}: {
  feature: GatedFeature;
  loggedIn: boolean;
  /** Apre il login (lo stesso modale del bottone account). */
  onUnlock: () => void;
  className?: string;
  /** Il contenuto vero, mostrato solo a chi può vederlo. */
  children: ReactNode;
}) {
  if (isFeatureUnlocked(feature, loggedIn)) return <>{children}</>;
  const title = t(LOCK_TEXT[feature].title);
  return (
    <div
      role="group"
      aria-label={t("lock.aria", { feature: title })}
      className={`flex items-center gap-3 bg-card px-3 py-2.5 ${className}`}
    >
      <span
        aria-hidden
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-accent/30 bg-accent/10 text-accent"
      >
        <LockIcon />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block type-overline font-medium text-ink-3">{title}</span>
        <span className="mt-0.5 block text-caption leading-snug text-ink-2">{t(LOCK_TEXT[feature].body)}</span>
      </span>
      <Button size="sm" onClick={onUnlock} className="shrink-0">
        {t("lock.cta")}
      </Button>
    </div>
  );
}

function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 18 18" fill="none" aria-hidden>
      <rect x="3.5" y="8" width="11" height="7.5" rx="1.8" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5.8 8V5.8a3.2 3.2 0 0 1 6.4 0V8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
