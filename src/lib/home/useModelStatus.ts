"use client";

import { useEffect, useState } from "react";
import { dataFreshness, type DataFreshness } from "./dataFreshness";
import { modelFallbackNotice, type ModelStatus } from "./modelFallback";

export type ModelStatusInfo = DataFreshness & {
  /** Avviso di ripiego dei modelli meteo (null = tutto regolare). */
  fallbackNotice: string | null;
  /** Modelli meteo caduti nell'ultimo giro (per l'indice di accordo). */
  degraded: ModelStatus["degraded"];
};

const NO_INFO: ModelStatusInfo = { bulletin: null, processed: null, staleNotice: null, updatedAgo: null, fallbackNotice: null, degraded: [] };
/** L'età si ricalcola ogni 5 minuti: una scheda lasciata aperta può diventare "non aggiornata". */
const TICK_MS = 5 * 60 * 1000;

/**
 * Stato dell'ultimo giro della pipeline per la scheda spot: bollettino usato,
 * "dati non aggiornati da X ore" e ripiego dei modelli. Una sola richiesta, al
 * caricamento (lo stato cambia a ogni giro, 2 volte al giorno); l'età invece
 * si ricalcola dall'ora attuale. Stato non leggibile = nessuna riga.
 */
export function useModelStatus(): ModelStatusInfo {
  const [status, setStatus] = useState<ModelStatus | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let cancelled = false;
    fetch("/api/grid/status")
      .then((res) => (res.ok ? (res.json() as Promise<ModelStatus>) : null))
      .then((s) => {
        if (!cancelled && s) setStatus(s);
      })
      .catch(() => undefined);
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);
  if (!status) return NO_INFO;
  const freshness = dataFreshness(status, now);
  // con la pipeline ferma l'avviso di ripiego sarebbe vecchio: vale solo quello di freschezza
  const fallbackNotice = freshness.staleNotice ? null : modelFallbackNotice(status.degraded);
  return { ...freshness, fallbackNotice, degraded: status.degraded ?? [] };
}
