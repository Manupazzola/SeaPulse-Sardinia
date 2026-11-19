"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * false nell'HTML generato sul server (e durante l'idratazione), true subito
 * dopo nel browser. Serve a ciò che dipende dall'ora attuale: la home è una
 * pagina statica generata alla build, quindi un'ora scritta lì sarebbe quella
 * della build (un dato falso) e React, trovando un testo diverso nel browser,
 * scarterebbe tutto l'HTML e ridisegnerebbe la pagina da capo (errore #418).
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
