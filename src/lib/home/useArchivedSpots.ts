"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { SpotVisibility } from "@/lib/supabase/enums";
import type { HomeSpot } from "./useHomeData";
import { registerArchivedSpots } from "./spotDataClient";

const NONE: HomeSpot[] = [];

/**
 * Spot archiviati (0032), solo per l'admin: sulla mappa con un colore diverso, con
 * semafori e previsioni (la pipeline li calcola ancora). Per chiunque altro l'RLS non
 * restituisce niente e questo hook non chiede nemmeno.
 */
export function useArchivedSpots(isAdmin: boolean): HomeSpot[] {
  const [spots, setSpots] = useState<HomeSpot[]>(NONE);

  useEffect(() => {
    if (!isAdmin) {
      registerArchivedSpots([]);
      return;
    }
    let cancelled = false;
    createClient()
      .from("spots")
      .select("id, slug, name, lat, lng, visibility")
      .not("archived_at", "is", null)
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const archived = data.map((s) => ({
          id: s.id,
          slug: s.slug,
          name: s.name,
          lat: s.lat,
          lng: s.lng,
          visibility: s.visibility as SpotVisibility,
          archived: true,
        }));
        registerArchivedSpots(archived.map((s) => s.id));
        setSpots(archived);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  return isAdmin ? spots : NONE;
}
