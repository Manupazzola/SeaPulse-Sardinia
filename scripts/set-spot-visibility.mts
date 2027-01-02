/**
 * Rende uno spot pubblico o nascosto (nascosto = pallino solo a zoom alto, fuori da
 * «Spot migliori» e senza cam). Cambia solo `spots.visibility`.
 *
 *   npx tsx --env-file=.env.development.local scripts/set-spot-visibility.mts <codice> <pubblico|nascosto> [--scrivi]
 *
 * Senza --scrivi mostra solo cosa farebbe. Poi: aggiornare `supabase/seed.sql` e, se diventa
 * pubblico, rigenerare i tempi di guida (`scripts/build-drive-times.py`).
 * Produzione: SEAPULSE_ALLOW_PROD=1 e --env-file=.env.local (vedi scripts/lib/supabaseTarget.ts).
 */
import { createClient } from "@supabase/supabase-js";
import { assertSafeTarget } from "./lib/supabaseTarget";

const [slug, visibility] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!slug || (visibility !== "pubblico" && visibility !== "nascosto")) throw new Error("Uso: <codice> <pubblico|nascosto> [--scrivi]");

assertSafeTarget();
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data: spot, error } = await db
  .from("spots")
  .select("id, slug, name, lat, lng, visibility, archived_at")
  .eq("slug", slug)
  .single();
if (error) throw error;
console.log(`${spot.name} (${spot.slug}) ${spot.lat}, ${spot.lng}${spot.archived_at ? " [archiviato]" : ""}: ${spot.visibility} → ${visibility}`);
if (spot.visibility === visibility) console.log("Già a posto.");
else if (!process.argv.includes("--scrivi")) console.log("Prova a vuoto: nessuna modifica. Per applicare aggiungi --scrivi.");
else {
  const { error: upd, count } = await db.from("spots").update({ visibility }, { count: "exact" }).eq("id", spot.id);
  if (upd) throw upd;
  console.log(`Scritto: ${count} spot.`);
}
