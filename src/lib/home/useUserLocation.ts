"use client";

import { useCallback, useState } from "react";

export type GeoStatus = "idle" | "requesting" | "granted" | "denied" | "unsupported";

/**
 * Non chiama getCurrentPosition automaticamente: il brief vuole il permesso
 * "richiesto con spiegazione del perché", quindi la UI mostra prima un banner
 * e solo un tap esplicito su "Consenti" innesca il prompt reale del browser.
 */
export function useUserLocation() {
  const [status, setStatus] = useState<GeoStatus>("idle");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);

  const request = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatus("unsupported");
      return;
    }
    setStatus("requesting");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setStatus("granted");
      },
      () => setStatus("denied"),
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }, []);

  const dismiss = useCallback(() => setStatus("denied"), []);

  return { status, location, request, dismiss };
}
