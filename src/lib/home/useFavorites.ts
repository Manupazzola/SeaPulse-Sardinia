"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { toggleId } from "./favorites";

const EMPTY: ReadonlySet<number> = new Set();

export type FavoritesState = {
  /** Spot preferiti dell'utente; vuoto per l'ospite e finché non sono caricati. */
  ids: ReadonlySet<number>;
  /** true quando i preferiti dell'utente sono caricati: prima la stella non si tocca (si salverebbe su un elenco a metà). */
  ready: boolean;
  /** Mette o toglie un preferito; false se il salvataggio non è riuscito (stato rimesso com'era). */
  toggle: (spotId: number) => Promise<boolean>;
  /** Ultimo spot il cui salvataggio è fallito (per dirlo vicino alla stella), null se nessuno. */
  failedSpotId: number | null;
};

/**
 * Spot preferiti (tabella `favorite_spots`, migrazione 0029, leggibile solo
 * dal proprietario). Solo per i registrati: servono a SeaPulse per ricordarsi
 * di lui, non cambiano nessun semaforo.
 *
 * La stella cambia subito al tocco e torna com'era se il DB dice di no
 * (rete assente, sessione scaduta): mai una stella piena per un preferito
 * che non è stato salvato. Ricaricati quando l'app torna in primo piano, così
 * un preferito messo da un altro telefono compare senza ricaricare la pagina.
 */
export function useFavorites(user: User | null): FavoritesState {
  const userId = user?.id ?? null;
  // con l'id del proprietario: dopo un logout o un cambio account non restano i preferiti di prima
  const [state, setState] = useState<{ userId: string; ids: ReadonlySet<number> } | null>(null);
  const [failed, setFailed] = useState<{ userId: string; spotId: number } | null>(null);
  const pending = useRef(new Set<number>());

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const load = async () => {
      // un salvataggio in corso vince sulla lettura: non rimettere la stella com'era prima del tocco
      if (pending.current.size > 0) return;
      const { data, error } = await createClient().from("favorite_spots").select("spot_id").eq("user_id", userId);
      if (cancelled || error || pending.current.size > 0) return;
      setState({ userId, ids: new Set(data.map((r) => r.spot_id)) });
    };
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId]);

  const ready = state !== null && state.userId === userId;
  const ids = ready ? state.ids : EMPTY;

  const toggle = useCallback(
    async (spotId: number) => {
      if (!userId || !ready || pending.current.has(spotId)) return false;
      const adding = !ids.has(spotId);
      pending.current.add(spotId);
      setFailed(null);
      setState((s) => (s && s.userId === userId ? { userId, ids: toggleId(s.ids, spotId) } : s));

      const table = createClient().from("favorite_spots");
      const { error } = adding
        ? // già messo da un altro telefono: va bene lo stesso
          await table.upsert({ user_id: userId, spot_id: spotId }, { onConflict: "user_id,spot_id", ignoreDuplicates: true })
        : await table.delete().eq("user_id", userId).eq("spot_id", spotId);
      pending.current.delete(spotId);

      if (error) {
        setState((s) => (s && s.userId === userId ? { userId, ids: toggleId(s.ids, spotId) } : s));
        setFailed({ userId, spotId });
        return false;
      }
      return true;
    },
    [userId, ready, ids],
  );

  return { ids, ready, toggle, failedSpotId: failed && failed.userId === userId ? failed.spotId : null };
}
