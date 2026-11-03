"use client";

import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/database.types";
import type { CalibrationInsert } from "./calibration";

export type CalibrationSpot = { id: number; name: string; lat: number; lng: number };
export type CalibrationEntry = Database["public"]["Tables"]["calibration_log"]["Row"];


export type CalibrationState = {
  /** null = ancora da sapere (o utente non loggato). */
  isAdmin: boolean | null;
  spots: CalibrationSpot[];
  /** Tutte le registrazioni dell'admin, dalla più recente (servono al confronto S2). */
  entries: CalibrationEntry[];
  error: string | null;
  save: (row: CalibrationInsert) => Promise<CalibrationEntry | null>;
  remove: (id: number) => Promise<boolean>;
};

/**
 * Diario di calibrazione (solo admin). La RLS di calibration_log lascia leggere e
 * scrivere solo chi è in calibration_admins: qui chiediamo is_calibration_admin()
 * solo per mostrare un messaggio chiaro invece di una pagina vuota.
 */
export function useCalibrationLog(user: User | null): CalibrationState {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [spots, setSpots] = useState<CalibrationSpot[]>([]);
  const [entries, setEntries] = useState<CalibrationEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const supabase = createClient();
    (async () => {
      const adminRes = await supabase.rpc("is_calibration_admin");
      if (cancelled) return;
      if (adminRes.error) {
        setError(adminRes.error.message);
        setIsAdmin(false);
        return;
      }
      setIsAdmin(adminRes.data === true);
      if (adminRes.data !== true) return;

      const [spotsRes, logRes] = await Promise.all([
        supabase.from("spots").select("id, name, lat, lng").order("name"),
        supabase
          .from("calibration_log")
          .select("*")
          // Tutte: il confronto previsto/reale lavora sull'intero diario (poche centinaia
          // di righe l'anno; il tetto di Supabase per richiesta è 1000)
          .order("observed_at", { ascending: false }),
      ]);
      if (cancelled) return;
      setError(spotsRes.error?.message ?? logRes.error?.message ?? null);
      setSpots(spotsRes.data ?? []);
      setEntries(logRes.data ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const save = useCallback(async (row: CalibrationInsert) => {
    const supabase = createClient();
    // select() dopo l'insert: torna la riga con la fotografia del modello scritta dal trigger
    const res = await supabase.from("calibration_log").insert(row).select("*").single();
    if (res.error) {
      setError(res.error.message);
      return null;
    }
    setError(null);
    setEntries((prev) => [res.data, ...prev].sort((a, b) => b.observed_at.localeCompare(a.observed_at)));
    return res.data;
  }, []);

  const remove = useCallback(async (id: number) => {
    const supabase = createClient();
    const res = await supabase.from("calibration_log").delete().eq("id", id);
    if (res.error) {
      setError(res.error.message);
      return false;
    }
    setEntries((prev) => prev.filter((e) => e.id !== id));
    return true;
  }, []);

  return { isAdmin: user ? isAdmin : null, spots, entries, error, save, remove };
}
