"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { CrowdLevel } from "@/lib/supabase/enums";

/** Tetto di sicurezza, non un limite pensato: "tutte le recensioni". */
const REVIEWS_LIMIT = 500;

export type SessionHistoryEntry = {
  id: number;
  spotName: string;
  startedAt: string;
  perceivedConditions: string | null;
  crowdLevel: CrowdLevel | null;
  /** Nascosta negli spot dopo 3 segnalazioni: la vedo solo io. */
  hidden: boolean;
  verified: boolean;
};

export type SessionHistory = {
  /** Sessioni chiuse CON recensione, più recenti prima. */
  reviews: SessionHistoryEntry[];
  /** Tutte le sessioni chiuse, recensite o no (per il contatore). */
  sessionCount: number;
};

export type SessionHistoryState = {
  entries: SessionHistory | null;
  loading: boolean;
};

/**
 * Recensioni dell'utente (sessioni chiuse con recensione) + numero totale di
 * sessioni chiuse, per "Le mie recensioni" nel pannello account. `enabled`
 * disattiva il fetch finché il modale non è davvero aperto sulla vista
 * account, stesso pattern di spotId null in useSpotDetail.ts.
 */
export function useSessionHistory(userId: string | null, enabled: boolean): SessionHistoryState {
  const [entries, setEntries] = useState<SessionHistory | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled || !userId) return;
    let cancelled = false;
    const supabase = createClient();
    (async () => {
      setLoading(true);
      const [reviewsRes, countRes, hiddenRes] = await Promise.all([
        supabase
          .from("sessions")
          .select("id, started_at, perceived_conditions, crowd_level, verified, spots(name)")
          .eq("user_id", userId)
          .eq("review_submitted", true)
          .not("ended_at", "is", null)
          .order("started_at", { ascending: false })
          .limit(REVIEWS_LIMIT),
        supabase
          .from("sessions")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .not("ended_at", "is", null),
        supabase.rpc("my_hidden_review_ids"),
      ]);
      const hiddenIds = new Set((hiddenRes.data ?? []) as number[]);
      if (cancelled) return;
      setEntries({
        reviews: (reviewsRes.data ?? []).map((row) => ({
          id: row.id,
          spotName: row.spots?.name ?? "Spot",
          startedAt: row.started_at,
          perceivedConditions: row.perceived_conditions,
          crowdLevel: row.crowd_level as CrowdLevel | null,
          hidden: hiddenIds.has(row.id),
          verified: row.verified,
        })),
        sessionCount: countRes.count ?? 0,
      });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, enabled]);

  return { entries, loading };
}
