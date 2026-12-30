"use client";

import { useCallback, useState } from "react";

export type GeoStatus = "idle" | "requesting" | "granted" | "denied" | "unsupported";

/**
 * Non chiama getCurrentPosition automaticamente: il brief vuole il permesso
 * "richiesto con spiegazione del perché", quindi la UI mostra prima un banner
 * e solo un tap esplicito su "Consenti" innesca il prompt reale del browser.
 */
export type UserFix = { lat: number; lng: number; atMs: number };

export function useUserLocation() {
  const [status, setStatus] = useState<GeoStatus>("idle");
  // `location` centra la mappa, una volta; `current` è l'ultima posizione nota (tempi di guida):
  // separate, così aggiornarla non sposta la mappa sotto le dita. Solo in memoria, mai salvate.
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [current, setCurrent] = useState<UserFix | null>(null);

  const request = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatus("unsupported");
      return;
    }
    setStatus("requesting");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        setLocation({ lat, lng });
        setCurrent({ lat, lng, atMs: Date.now() });
        setStatus("granted");
      },
      () => setStatus("denied"),
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }, []);

  /**
   * Rilegge la posizione usando il permesso GIÀ dato: se non c'è non fa niente (mai una
   * seconda domanda). Se la lettura fallisce resta l'ultima nota, con la sua ora.
   */
  const refresh = useCallback(() => {
    if (status !== "granted") return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setCurrent({ lat: pos.coords.latitude, lng: pos.coords.longitude, atMs: Date.now() }),
      (error) => {
        if (error.code !== error.PERMISSION_DENIED) return;
        setCurrent(null);
        setStatus("denied");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60_000 },
    );
  }, [status]);

  const dismiss = useCallback(() => setStatus("denied"), []);

  return { status, location, current, request, refresh, dismiss };
}
