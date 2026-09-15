import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { env } from "@/config/env";
import type { Database } from "./database.types";

// Client con service_role key: bypassa la RLS, va usato SOLO in codice server
// non esposto al client (es. il cron di aggiornamento dati). Mai importare
// da un Client Component.
export function createServiceClient() {
  return createSupabaseClient<Database>(env.supabaseUrl(), env.supabaseServiceRoleKey(), {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
