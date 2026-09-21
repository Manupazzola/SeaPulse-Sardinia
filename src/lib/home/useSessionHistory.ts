"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { CrowdLevel } from "@/lib/supabase/enums";

const HISTORY_LIMIT = 20;

export type SessionHistoryEntry = {
  id: number;
  spotName: string;
  startedAt: string;
  reviewSubmitted: boolean;
  perceivedConditions: string | null;
  crowdLevel: CrowdLevel | null;
};

export type SessionHistoryState = {
  entries: SessionHistoryEntry[] | null;
  loading: boolean;
};

/**
 * Sessioni chiuse (ended_at valorizzato), più recenti prima — per la sezione
 * "Le mie sessioni" nel pannello account. `enabled` disattiva il fetch
 * finché il modale non è davvero aperto sulla vista account, stesso pattern
 * di spotId null in useSpotDetail.ts.
 */
export function useSessionHistory(userId: string | null, enabled: boolean): SessionHistoryState {
  const [entries, setEntries] = useState<SessionHistoryEntry[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled || !userId) return;
    let cancelled = false;
    const supabase = createClient();
    (async () => {
      setLoading(true);
      const { data } = await supabase
        .from("sessions")
        .select("id, started_at, review_submitted, perceived_conditions, crowd_level, spots(name)")
        .eq("user_id", userId)
        .not("ended_at", "is", null)
        .order("started_at", { ascending: false })
        .limit(HISTORY_LIMIT);
      if (cancelled) return;
      setEntries(
        (data ?? []).map((row) => ({
          id: row.id,
          spotName: row.spots?.name ?? "Spot",
          startedAt: row.started_at,
          reviewSubmitted: row.review_submitted,
          perceivedConditions: row.perceived_conditions,
          crowdLevel: row.crowd_level as CrowdLevel | null,
        })),
      );
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, enabled]);

  return { entries, loading };
}
