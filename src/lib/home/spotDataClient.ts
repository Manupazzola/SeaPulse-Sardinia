import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { createPublicClient } from "@/lib/supabase/publicClient";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Spot archiviati (0032) caricati per l'admin: l'RLS li nasconde al client pubblico
 * (anonimo), quindi previsioni e semafori di questi soli spot si leggono col client
 * dell'account. Tutti gli altri restano sul client pubblico (v. publicClient.ts: i dati
 * per decidere se entrare in acqua non devono dipendere dall'account).
 */
const archivedSpotIds = new Set<number>();

export function registerArchivedSpots(ids: Iterable<number>): void {
  archivedSpotIds.clear();
  for (const id of ids) archivedSpotIds.add(id);
}

export function isArchivedSpot(spotId: number): boolean {
  return archivedSpotIds.has(spotId);
}

/** Client con cui leggere i dati di uno spot: dell'account se archiviato, pubblico altrimenti. */
export function spotDataClient(spotId: number | null): SupabaseClient<Database> {
  return spotId !== null && archivedSpotIds.has(spotId) ? createClient() : createPublicClient();
}
