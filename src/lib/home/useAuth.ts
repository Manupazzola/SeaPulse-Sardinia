"use client";

import { useCallback, useEffect, useState } from "react";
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
  /** true se l'utente è loggato ma non ha ancora scelto un livello davvero
   *  (vedi sotto il perché) — usato per chiedierlo una tantum invece di
   *  tenere silenziosamente il default senza che nessuno se ne accorga. */
  needsLevelSetup: boolean;
  /** Salva il livello scelto (upsert su user_sport_levels) e aggiorna lo stato. */
  setSurfLevel: (level: SurfLevel) => Promise<void>;
};

const SPORT_ID = "surf";

/**
 * Autenticazione + livello surf dell'utente: non più un selettore in ogni
 * scheda spot, ma un attributo dell'account (`user_sport_levels`, già nello
 * schema — vedi migrazione 0001, mai collegato finché non c'era un login).
 * Chi non è loggato resta su DEFAULT_SURF_LEVEL senza alcun prompt.
 *
 * Al primo login dopo una registrazione via email, se l'account non ha
 * ancora una riga in user_sport_levels, la crea dal livello scelto nel form
 * (salvato in user_metadata al signUp) — funziona anche quando la conferma
 * email arriva più tardi del signUp stesso.
 *
 * Con Google (OAuth) invece non c'è modo di far arrivare una scelta fatta
 * prima del redirect: il browser lascia la pagina per andare su Google e
 * torna con solo email/nome/avatar, mai il nostro "surf_level" — chi si
 * registra così e sceglie "Praticante" nel selettore del form email (visibile
 * sulla stessa schermata, ma che non c'entra col bottone Google) si ritrova
 * comunque sul default, segnalato dall'utente. Invece di scrivere in
 * silenzio un default che nessuno ha davvero scelto, qui si segnala
 * `needsLevelSetup=true` e si lascia che sia l'app (AuthModal) a chiederlo
 * una volta, esplicitamente.
 */
export function useAuth(): AuthState {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [surfLevel, setSurfLevelState] = useState<SurfLevel>(DEFAULT_SURF_LEVEL);
  const [needsLevelSetup, setNeedsLevelSetup] = useState(false);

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
        setSurfLevelState(data.level_code);
        setNeedsLevelSetup(false);
        return;
      }

      const metaLevel = current.user_metadata?.surf_level;
      if (isSurfLevel(metaLevel)) {
        // Scelto davvero in un form email prima della conferma: si può
        // salvare subito, non serve richiederlo.
        setSurfLevelState(metaLevel);
        setNeedsLevelSetup(false);
        await supabase
          .from("user_sport_levels")
          .upsert({ user_id: current.id, sport_id: SPORT_ID, level_code: metaLevel });
        return;
      }

      // Nessuna riga, nessun metadata valido: tipicamente primo accesso via
      // Google. Si usa il default solo per non rompere il resto dell'app
      // nel frattempo, ma non si scrive nulla finché non è una scelta vera.
      setSurfLevelState(DEFAULT_SURF_LEVEL);
      setNeedsLevelSetup(true);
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
      else {
        setSurfLevelState(DEFAULT_SURF_LEVEL);
        setNeedsLevelSetup(false);
      }
    });

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const setSurfLevel = useCallback(async (level: SurfLevel) => {
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    setSurfLevelState(level);
    setNeedsLevelSetup(false);
    await supabase
      .from("user_sport_levels")
      .upsert({ user_id: data.user.id, sport_id: SPORT_ID, level_code: level });
  }, []);

  return { user, loading, surfLevel, needsLevelSetup, setSurfLevel };
}
