"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

export type AuthState = {
  user: User | null;
  /** true solo mentre si stabilisce se c'è già una sessione, al primo mount. */
  loading: boolean;
};

/**
 * Sessione Supabase Auth. Il livello surf non è più un attributo
 * dell'account: la scheda spot mostra il giudizio di entrambi i livelli
 * (Beginner e Surfer, vedi surfLevel.ts), quindi non c'è niente da chiedere
 * né in registrazione né dopo il primo accesso con Google.
 * (`user_sport_levels` resta nello schema, semplicemente non si usa più.)
 */
export function useAuth(): AuthState {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    (async () => {
      const { data } = await supabase.auth.getUser();
      if (cancelled) return;
      setUser(data.user);
      setLoading(false);
    })();

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!cancelled) setUser(session?.user ?? null);
    });

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
    };
  }, []);

  return { user, loading };
}
