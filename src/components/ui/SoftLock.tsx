"use client";

import type { ReactNode } from "react";
import { isFeatureUnlocked, type GatedFeature } from "@/lib/home/featureGates";
import { t, type MessageKey } from "@/lib/i18n/t";
import { Button } from "./Button";

/**
 * Nome di ogni funzione dietro login: aggiungere un interruttore in
 * `featureGates.ts` obbliga (errore di tipo) a scriverlo.
 */
const LOCK_TITLE: Record<GatedFeature, MessageKey> = {
  bestWindows: "windows.title",
  webcams: "cams.title",
  hourlyDetail: "hourly.subtitle",
};

/** "Cam nelle vicinanze: disponibile con un account gratuito". */
export const lockLabel = (feature: GatedFeature) => t("lock.aria", { feature: t(LOCK_TITLE[feature]) });

/**
 * "Lucchetto morbido" (design S2, pensato per la Fase 4): al posto di una
 * funzione per registrati, l'ospite vede che esiste, cosa gli serve per
 * vederla e un bottone per accedere, invece di un buco senza spiegazioni.
 *
 * - Accetta solo le funzioni di `featureGates.ts`, dove per regola non
 *   stanno mai semafori, temporali, avvisi né la previsione a 7 giorni: la
 *   sicurezza non si chiude mai.
 * - Il contenuto chiuso non si mostra, nemmeno sfocato: niente valori finti né
 *   veri nascosti nella pagina. Il testo può dire quanti elementi ci sono, e il
 *   numero è sempre quello vero.
 * - Il colore è l'accento dell'app, mai i colori del semaforo.
 */
export function SoftLock({
  feature,
  loggedIn,
  onUnlock,
  body,
  className = "",
  children,
}: {
  feature: GatedFeature;
  loggedIn: boolean;
  /** Apre il login (lo stesso modale del bottone account). */
  onUnlock: () => void;
  /** Cosa si ottiene accedendo (già passato da `t`). */
  body: string;
  className?: string;
  /** Il contenuto vero, mostrato solo a chi può vederlo. */
  children: ReactNode;
}) {
  if (isFeatureUnlocked(feature, loggedIn)) return <>{children}</>;
  return (
    <div
      role="group"
      aria-label={lockLabel(feature)}
      className={`flex items-center gap-3 bg-card px-3 py-2.5 ${className}`}
    >
      <span
        aria-hidden
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-accent/30 bg-accent/10 text-accent"
      >
        <LockIcon />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block type-overline font-medium text-ink-3">{t(LOCK_TITLE[feature])}</span>
        <span className="mt-0.5 block text-caption leading-snug text-ink-2">{body}</span>
      </span>
      <Button size="sm" onClick={onUnlock} className="shrink-0">
        {t("lock.cta")}
      </Button>
    </div>
  );
}

export function LockIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden>
      <rect x="3.5" y="8" width="11" height="7.5" rx="1.8" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5.8 8V5.8a3.2 3.2 0 0 1 6.4 0V8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
