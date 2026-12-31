"use client";

import { useEffect, useState } from "react";
import { createPublicClient } from "@/lib/supabase/publicClient";

export type SpotWebcam = {
  name: string;
  owner: string;
  url: string;
  distanceKm: number;
  /** true = inquadra proprio lo spot; false = cam vicina, solo indicativa. */
  direct: boolean;
  seaNote: string;
};

/** Più vicina prima; a pari distanza, prima quella che inquadra lo spot. */
export function sortWebcams(webcams: SpotWebcam[]): SpotWebcam[] {
  return [...webcams].sort((a, b) => a.distanceKm - b.distanceKm || Number(b.direct) - Number(a.direct));
}

const NONE: SpotWebcam[] = [];

/**
 * Webcam di terzi collegate allo spot aperto (0034). Client pubblico: vale anche per gli
 * ospiti e l'RLS non restituisce niente per gli spot archiviati o nascosti. Funzione
 * accessoria: in caricamento, con un errore o senza cam l'elenco è vuoto e basta.
 */
export function useSpotWebcams(spotId: number): SpotWebcam[] {
  const [state, setState] = useState<{ spotId: number; webcams: SpotWebcam[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    createPublicClient()
      .from("spot_webcams")
      .select("distanza_km, copertura, nota_mare, webcams!inner(nome, proprietario, url)")
      .eq("spot_id", spotId)
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        setState({
          spotId,
          webcams: sortWebcams(
            data.map((row) => ({
              name: row.webcams.nome,
              owner: row.webcams.proprietario,
              url: row.webcams.url,
              distanceKm: row.distanza_km,
              direct: row.copertura === "diretta",
              seaNote: row.nota_mare,
            })),
          ),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [spotId]);

  return state?.spotId === spotId ? state.webcams : NONE;
}
