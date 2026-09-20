"use client";

import { useSyncExternalStore } from "react";

/**
 * Stessa soglia del breakpoint `lg:` di Tailwind: sopra, layout desktop a
 * pannello laterale fisso; sotto, layout mobile (bottom sheet + isola ora).
 * Non è un semplice reflow CSS — i due layout montano alberi diversi (la
 * scheda spot vive dentro l'aside su desktop, come overlay sulla mappa su
 * mobile) perché le interazioni sono abbastanza diverse da non poter essere
 * la stessa gerarchia DOM ridipinta via classi responsive.
 */
const QUERY = "(min-width: 1024px)";

function subscribe(callback: () => void): () => void {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getSnapshot(): boolean {
  return window.matchMedia(QUERY).matches;
}

function getServerSnapshot(): boolean {
  // Il server non conosce la viewport: si assume mobile, corretto subito
  // dopo l'idratazione. Stesso tradeoff di sportFilter/surfLevel — qui in
  // più c'è un mount aggiuntivo lato client se si apre da desktop, accettato
  // per ora mentre il layout desktop è ancora in iterazione.
  return false;
}

export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
