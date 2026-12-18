"use client";

import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { avatarUrl } from "./avatar";

export type Profile = {
  displayName: string;
  anonymousReviews: boolean;
};

export const DISPLAY_NAME_MAX = 40;

/**
 * Nome visibile di partenza: quello di Google se c'è, altrimenti "Surfista" con un numero
 * di 4 cifre preso dall'id (stabile per l'utente). Mai niente dell'email (18/12/2026: prima
 * era la parte prima della @, che spesso è nome e cognome). Il numero lo distingue da
 * "Surfista" senza numero, che è l'etichetta delle recensioni anonime.
 */
export function defaultDisplayName(user: Pick<User, "id" | "user_metadata">): string {
  const meta = user.user_metadata ?? {};
  const fromProvider = [meta.full_name, meta.name].find((v) => typeof v === "string" && v.trim()) as
    | string
    | undefined;
  return fromProvider?.trim().slice(0, DISPLAY_NAME_MAX) || `Surfista ${idNumber(user.id)}`;
}

/** 4 cifre dalle ultime cifre esadecimali dell'id (uuid). */
function idNumber(id: string): string {
  const hex = id.replace(/[^0-9a-f]/gi, "").slice(-6) || "0";
  return String(parseInt(hex, 16) % 10000).padStart(4, "0");
}

export type ProfileState = {
  profile: Profile | null;
  setDisplayName: (name: string) => Promise<boolean>;
  setAnonymousReviews: (value: boolean) => Promise<boolean>;
};

/**
 * Profilo pubblico (tabella `profiles`, leggibile SOLO dal proprietario:
 * gli altri vedono nome e foto solo tramite spot_reviews(), vedi migrazione
 * 0013). Creato al primo accesso con i valori di default; la foto si tiene
 * allineata a quella dell'account (scelta in SeaPulse o di Google), così le
 * recensioni mostrano sempre quella attuale.
 */
export function useProfile(user: User | null): ProfileState {
  // con l'id del proprietario: dopo un logout/cambio account non si mostra il profilo di prima
  const [state, setState] = useState<{ userId: string; profile: Profile } | null>(null);
  const userId = user?.id ?? null;
  const profile = state && state.userId === userId ? state.profile : null;
  const photo = avatarUrl(user);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const supabase = createClient();
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("display_name, anonymous_reviews, avatar_url")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      if (!data) {
        const fresh = { user_id: user.id, display_name: defaultDisplayName(user), avatar_url: photo };
        await supabase.from("profiles").insert(fresh);
        if (!cancelled)
          setState({ userId: user.id, profile: { displayName: fresh.display_name, anonymousReviews: false } });
        return;
      }
      setState({
        userId: user.id,
        profile: { displayName: data.display_name, anonymousReviews: data.anonymous_reviews },
      });
      if (data.avatar_url !== photo) {
        await supabase
          .from("profiles")
          .update({ avatar_url: photo, updated_at: new Date().toISOString() })
          .eq("user_id", user.id);
      }
    })();
    return () => {
      cancelled = true;
    };
    // user intero no: cambia oggetto a ogni refresh di sessione; contano id e foto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, photo]);

  const update = useCallback(
    async (patch: { display_name?: string; anonymous_reviews?: boolean }) => {
      if (!userId) return false;
      const { error } = await createClient()
        .from("profiles")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("user_id", userId);
      if (error) return false;
      setState((s) =>
        s && s.userId === userId
          ? {
              userId,
              profile: {
                displayName: patch.display_name ?? s.profile.displayName,
                anonymousReviews: patch.anonymous_reviews ?? s.profile.anonymousReviews,
              },
            }
          : s,
      );
      return true;
    },
    [userId],
  );

  const setDisplayName = useCallback(
    (name: string) => {
      const clean = name.trim().slice(0, DISPLAY_NAME_MAX);
      return clean ? update({ display_name: clean }) : Promise.resolve(false);
    },
    [update],
  );
  const setAnonymousReviews = useCallback((value: boolean) => update({ anonymous_reviews: value }), [update]);

  return { profile, setDisplayName, setAnonymousReviews };
}
