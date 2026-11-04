"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { CrowdLevel } from "@/lib/supabase/enums";
import { feelingLabel, seaQualityLabel, waveBandLabel, windBandLabel } from "@/lib/home/reviewScales";

export type SpotReview = {
  id: number;
  startedAt: string;
  crowdLevel: CrowdLevel | null;
  text: string | null;
  /** Scelte rapide (0024), già tradotte in etichetta; null se non date. */
  waveLabel: string | null;
  windLabel: string | null;
  seaLabel: string | null;
  feelingLabel: string | null;
  /** "Surfista" se l'autore ha scelto le recensioni anonime (vedi migrazione 0013). */
  authorName: string;
  authorAvatarUrl: string | null;
  authorSessions: number;
  authorReviews: number;
  /** Autore con almeno una recensione nascosta dopo segnalazioni (migrazione 0014). */
  authorFlagged: boolean;
  /** Sessione iniziata entro 2 km dallo spot (GPS all'avvio). */
  verified: boolean;
  isMine: boolean;
  /** L'ho già segnalata io: niente secondo "Segnala". */
  alreadyReported: boolean;
};

export type ReportReason = "falsa" | "offensiva" | "spam" | "altro";

export type SpotReviewsState = {
  reviews: SpotReview[];
  total: number;
  loading: boolean;
  error: string | null;
  /** Carica la pagina successiva (solo se ce ne sono altre). */
  loadMore: () => void;
  hasMore: boolean;
  /** Segnala una recensione altrui; true se registrata (o già segnalata prima). */
  report: (reviewId: number, reason: ReportReason) => Promise<boolean>;
};

type Row = {
  id: number;
  started_at: string;
  crowd_level: string | null;
  perceived_conditions: string | null;
  review_wave_band: string | null;
  review_wind_band: string | null;
  review_sea_quality: string | null;
  review_feeling: string | null;
  author_name: string;
  author_avatar_url: string | null;
  author_sessions: number;
  author_reviews: number;
  author_flagged: boolean;
  verified: boolean;
  is_mine: boolean;
  already_reported: boolean;
  total_count: number;
};

const toReview = (r: Row): SpotReview => ({
  id: r.id,
  startedAt: r.started_at,
  crowdLevel: r.crowd_level as CrowdLevel | null,
  text: r.perceived_conditions?.trim() || null,
  waveLabel: waveBandLabel(r.review_wave_band),
  windLabel: windBandLabel(r.review_wind_band),
  seaLabel: seaQualityLabel(r.review_sea_quality),
  feelingLabel: feelingLabel(r.review_feeling),
  authorName: r.author_name,
  authorAvatarUrl: r.author_avatar_url,
  authorSessions: r.author_sessions,
  authorReviews: r.author_reviews,
  authorFlagged: r.author_flagged,
  verified: r.verified,
  isMine: r.is_mine,
  alreadyReported: r.already_reported,
});

/**
 * Recensioni pubbliche di uno spot, più recenti prima, tramite la funzione
 * spot_reviews() (solo campi sicuri, anonimato applicato lato database).
 * `pageSize` 2 per l'anteprima nella scheda, di più per la vista completa.
 */
export function useSpotReviews(spotId: number | null, pageSize: number): SpotReviewsState {
  const [state, setState] = useState<{ key: string; reviews: SpotReview[]; total: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = `${spotId}:${pageSize}`;

  const fetchPage = useCallback(
    async (offset: number) => {
      if (spotId === null) return null;
      const { data, error: rpcError } = await createClient().rpc("spot_reviews", {
        p_spot_id: spotId,
        p_limit: pageSize,
        p_offset: offset,
      });
      if (rpcError) throw new Error(rpcError.message);
      const rows = (data ?? []) as Row[];
      return { reviews: rows.map(toReview), total: rows[0]?.total_count ?? 0 };
    },
    [spotId, pageSize],
  );

  useEffect(() => {
    if (spotId === null) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const page = await fetchPage(0);
        if (!cancelled && page) setState({ key, ...page });
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [spotId, key, fetchPage]);

  const current = state && state.key === key ? state : null;
  const reviews = current?.reviews ?? [];
  const total = current?.total ?? 0;

  const loadMore = useCallback(() => {
    if (!current || loading || current.reviews.length >= current.total) return;
    setLoading(true);
    fetchPage(current.reviews.length)
      .then((page) => {
        if (page) setState((s) => (s && s.key === key ? { ...s, reviews: [...s.reviews, ...page.reviews] } : s));
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, [current, loading, fetchPage, key]);

  const report = useCallback(
    async (reviewId: number, reason: ReportReason) => {
      const { error: insertError } = await createClient()
        .from("review_reports")
        .insert({ session_id: reviewId, reason });
      // 23505 = già segnalata da me (vincolo unique): per chi la vede è la stessa cosa
      const ok = !insertError || insertError.code === "23505";
      if (ok) {
        setState((s) =>
          s ? { ...s, reviews: s.reviews.map((r) => (r.id === reviewId ? { ...r, alreadyReported: true } : r)) } : s,
        );
      }
      return ok;
    },
    [],
  );

  return { reviews, total, loading, error, loadMore, hasMore: reviews.length < total, report };
}
