"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

/**
 * Solo per mostrare all'admin la scorciatoia al diario (finestra dell'account): la
 * protezione vera è la RLS di calibration_log. Falso finché non si sa, e per chi non è admin.
 */
export function useIsCalibrationAdmin(user: User | null): boolean {
  const [admin, setAdmin] = useState<{ userId: string; value: boolean } | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    createClient()
      .rpc("is_calibration_admin")
      .then(({ data, error }) => {
        if (!cancelled) setAdmin({ userId: user.id, value: !error && data === true });
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  return !!user && admin?.userId === user.id && admin.value;
}
