"use client";

import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { CrowdLevel } from "@/lib/supabase/enums";
import type { SeaQuality, WindBand } from "@/lib/calibration/calibration";
import type { ReviewFeeling, ReviewWaveBand } from "@/lib/home/reviewScales";

const SPORT_ID = "surf";
/** Sotto questa soglia una sessione non conta come "vera": chiudere subito
 *  dopo l'apertura (tap per sbaglio, ripensamento) non deve chiedere una
 *  recensione né lasciare traccia nel diario — richiesta esplicita dell'utente. */
export const MIN_SESSION_MINUTES = 15;

export type ActiveSession = {
  id: number;
  spotId: number;
  spotName: string;
  startedAt: string;
};

export type SessionReview = {
  perceivedConditions?: string;
  crowdLevel?: CrowdLevel;
  /** Scelte rapide (0024): pubbliche e usate per la calibrazione se la sessione è ✓ sul posto. */
  waveBand?: ReviewWaveBand;
  windBand?: WindBand;
  seaQuality?: SeaQuality;
  feeling?: ReviewFeeling;
};

export type SessionState = {
  /** null se non loggato, se non c'è nessuna sessione in corso, o mentre si sta caricando. */
  active: ActiveSession | null;
  loading: boolean;
  start: (spot: { id: number; name: string }) => Promise<void>;
  /** review facoltativa: se assente (o tutti i campi vuoti) la sessione si chiude senza recensione. */
  end: (review?: SessionReview) => Promise<void>;
};

const POSITION_TIMEOUT_MS = 8000;

/** Posizione attuale una tantum, o null (permesso negato, non disponibile, troppo lenta). */
function currentPosition(): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: POSITION_TIMEOUT_MS, maximumAge: 60_000 },
    );
  });
}

/**
 * Diario sessioni (solo surf per ora — vedi kayak_zone_id nello schema per
 * quando arriverà). Stato server-autoritativo (`sessions.ended_at is null`),
 * non locale: la sessione "in corso" resta corretta anche chiudendo e
 * riaprendo l'app, o cambiando dispositivo. Nasce solo su azione esplicita
 * dell'utente (bottone "sto entrando in acqua" nella scheda spot), mai
 * all'apertura dell'app — richiesta esplicita del brief.
 */
export function useSession(user: User | null): SessionState {
  const [active, setActive] = useState<ActiveSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    (async () => {
      if (!user) {
        setActive(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      const { data } = await supabase
        .from("sessions")
        .select("id, started_at, spot_id, spots(name)")
        .eq("user_id", user.id)
        .eq("sport_id", SPORT_ID)
        .is("ended_at", null)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (cancelled) return;
      if (data && data.spot_id !== null) {
        setActive({
          id: data.id,
          spotId: data.spot_id,
          spotName: data.spots?.name ?? "",
          startedAt: data.started_at,
        });
      } else {
        setActive(null);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const start = useCallback(
    async (spot: { id: number; name: string }) => {
      if (!user) return;
      const supabase = createClient();
      const startedAt = new Date().toISOString();
      // Posizione SOLO per la "sessione verificata": il database calcola se sei
      // entro 2 km dallo spot e cancella subito le coordinate (migrazione 0014).
      // Permesso negato o GPS lento: si parte lo stesso, semplicemente non verificata.
      const position = await currentPosition();
      const { data } = await supabase
        .from("sessions")
        .insert({
          user_id: user.id,
          sport_id: SPORT_ID,
          spot_id: spot.id,
          started_at: startedAt,
          start_lat: position?.lat ?? null,
          start_lng: position?.lng ?? null,
        })
        .select("id")
        .single();
      if (!data) return;
      setActive({ id: data.id, spotId: spot.id, spotName: spot.name, startedAt });
    },
    [user],
  );

  const end = useCallback(
    async (review?: SessionReview) => {
      if (!active) return;
      const supabase = createClient();
      const elapsedMinutes = (Date.now() - new Date(active.startedAt).getTime()) / 60_000;

      if (elapsedMinutes < MIN_SESSION_MINUTES) {
        // Troppo corta per contare: si cancella del tutto, non resta come
        // sessione "senza recensione" nel diario — non è mai stata chiesta
        // nessuna recensione per arrivare qui (vedi SessionPill.tsx).
        await supabase.from("sessions").delete().eq("id", active.id);
        setActive(null);
        return;
      }

      const conditions = review?.perceivedConditions?.trim() || null;
      const hasReview = Boolean(
        conditions ||
          review?.crowdLevel ||
          review?.waveBand ||
          review?.windBand ||
          review?.seaQuality ||
          review?.feeling,
      );
      // I campi model_* li scrive il trigger del database (0024), non il client.
      await supabase
        .from("sessions")
        .update({
          ended_at: new Date().toISOString(),
          perceived_conditions: conditions,
          crowd_level: review?.crowdLevel ?? null,
          review_wave_band: review?.waveBand ?? null,
          review_wind_band: review?.windBand ?? null,
          review_sea_quality: review?.seaQuality ?? null,
          review_feeling: review?.feeling ?? null,
          review_submitted: hasReview,
        })
        .eq("id", active.id);
      setActive(null);
    },
    [active],
  );

  return { active, loading, start, end };
}
