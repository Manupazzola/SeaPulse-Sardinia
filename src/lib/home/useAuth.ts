"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_SURF_LEVEL, isSurfLevel, type SurfLevel } from "./surfLevel";

export type AuthState = {
  user: User | null;
  /** true solo mentre si stabilisce se c'è già una sessione, al primo mount. */
  loading: boolean;
  /** Livello surf dell'account, o DEFAULT_SURF_LEVEL se non loggato — mai
   *  un buco: il resto dell'app può sempre leggere un livello valido. */
  surfLevel: SurfLevel;
};

const SPORT_ID = "surf";

/**
 * Autenticazione + livello surf dell'utente: non più un selettore in ogni
 * scheda spot, ma un attributo dell'account (`user_sport_levels`, già nello
 * schema — vedi migrazione 0001, mai collegato finché non c'era un login).
 * Chi non è loggato resta su DEFAULT_SURF_LEVEL senza alcun prompt.
 *
 * Al primo login dopo la registrazione, se l'account non ha ancora una riga
 * in user_sport_levels, la crea dal livello scelto in fase di registrazione
 * (salvato in user_metadata al momento del signUp — vedi AuthModal) — così
 * funziona anche quando la conferma email arriva più tardi del signUp.
 */
export function useAuth(): AuthState {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [surfLevel, setSurfLevel] = useState<SurfLevel>(DEFAULT_SURF_LEVEL);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    const syncLevel = async (current: User) => {
      const { data } = await supabase
        .from("user_sport_levels")
        .select("level_code")
        .eq("user_id", current.id)
        .eq("sport_id", SPORT_ID)
        .maybeSingle();
      if (cancelled) return;

      if (data && isSurfLevel(data.level_code)) {
        setSurfLevel(data.level_code);
        return;
      }

      const metaLevel = current.user_metadata?.surf_level;
      const initial = isSurfLevel(metaLevel) ? metaLevel : DEFAULT_SURF_LEVEL;
      setSurfLevel(initial);
      await supabase
        .from("user_sport_levels")
        .upsert({ user_id: current.id, sport_id: SPORT_ID, level_code: initial });
    };

    (async () => {
      const { data } = await supabase.auth.getUser();
      if (cancelled) return;
      setUser(data.user);
      if (data.user) await syncLevel(data.user);
      if (!cancelled) setLoading(false);
    })();

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (cancelled) return;
      setUser(session?.user ?? null);
      if (session?.user) void syncLevel(session.user);
      else setSurfLevel(DEFAULT_SURF_LEVEL);
    });

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
    };
  }, []);

  return { user, loading, surfLevel };
}
