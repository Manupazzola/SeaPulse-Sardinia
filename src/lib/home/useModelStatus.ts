"use client";

import { useEffect, useState } from "react";
import { modelFallbackNotice, type ModelStatus } from "./modelFallback";

/**
 * Avviso di ripiego dei modelli meteo (null = tutto regolare o stato non
 * leggibile). Una sola richiesta, al caricamento: lo stato cambia a ogni giro
 * della pipeline (2 volte al giorno), non a ogni apertura di scheda.
 */
export function useModelFallbackNotice(): string | null {
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/grid/status")
      .then((res) => (res.ok ? (res.json() as Promise<ModelStatus>) : null))
      .then((status) => {
        if (!cancelled && status) setNotice(modelFallbackNotice(status.degraded));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  return notice;
}
