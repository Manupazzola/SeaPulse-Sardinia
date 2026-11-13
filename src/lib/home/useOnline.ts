"use client";

import { useSyncExternalStore } from "react";
import { APP_TIME_ZONE } from "./hourOffset";
import { intlLocale, t } from "@/lib/i18n/t";

/**
 * Stato della rete come numero (stabile per useSyncExternalStore):
 * -1 = in rete; 0 = offline, da quando non si sa; > 0 = offline da quel momento (ms).
 */
export const ONLINE = -1;
export const OFFLINE_SINCE_UNKNOWN = 0;

let offlineSinceMs: number | null = null;

function subscribe(onChange: () => void): () => void {
  const goOffline = () => {
    offlineSinceMs = Date.now();
    onChange();
  };
  const goOnline = () => {
    offlineSinceMs = null;
    onChange();
  };
  window.addEventListener("offline", goOffline);
  window.addEventListener("online", goOnline);
  return () => {
    window.removeEventListener("offline", goOffline);
    window.removeEventListener("online", goOnline);
  };
}

const getSnapshot = () => (navigator.onLine ? ONLINE : (offlineSinceMs ?? OFFLINE_SINCE_UNKNOWN));
const getServerSnapshot = () => ONLINE;

const timeInZone = new Intl.DateTimeFormat(intlLocale(), { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE });

/**
 * Avviso "Sei offline…" dallo stato della rete; null se in rete. L'ora è
 * quella in cui il browser ha perso la rete (ora italiana): se non la
 * conosciamo non ne inventiamo una.
 */
export function offlineNotice(state: number): string | null {
  if (state === ONLINE) return null;
  if (state === OFFLINE_SINCE_UNKNOWN) return t("offline.unknown");
  return t("offline.since", { time: timeInZone.format(new Date(state)) });
}

/**
 * Avviso offline per l'interfaccia (null = in rete). Senza rete l'app aperta
 * continua a mostrare ciò che aveva già caricato: va detto, perché non si
 * aggiorna più. Segue gli eventi online/offline del browser, che dicono solo
 * se c'è una rete, non se il nostro server risponde: per quello restano i
 * messaggi di errore dei singoli riquadri.
 */
export function useOfflineNotice(): string | null {
  return offlineNotice(useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot));
}
