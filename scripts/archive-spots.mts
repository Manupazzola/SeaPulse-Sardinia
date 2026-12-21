/**
 * Archivia (o riattiva) spot: sparisce per tutti tranne gli admin, non si cancella
 * niente (migrazione 0032; recensioni, diario, preferiti, avvisi e previsioni restano).
 *
 *   npx tsx --env-file=.env.development.local scripts/archive-spots.mts <codice…> [--da-file <percorso>] [--riattiva] [--scrivi]
 *
 * --da-file: un codice per riga (righe vuote e "#" ignorate). Senza --scrivi mostra solo
 * cosa farebbe. Si ferma se un codice non esiste. La lista degli spot archiviati NON va in
 * git (la repo pubblica la mostrerebbe): tienila in COSE DA UMANO/.
 * Produzione: SEAPULSE_ALLOW_PROD=1 e --env-file=.env.local (vedi scripts/lib/supabaseTarget.ts).
 */
import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { assertSafeTarget } from "./lib/supabaseTarget";

const args = process.argv.slice(2);
const write = args.includes("--scrivi");
const reactivate = args.includes("--riattiva");
const fileIdx = args.indexOf("--da-file");
const fromFile =
  fileIdx >= 0
    ? readFileSync(args[fileIdx + 1], "utf8")
        .split("\n")
        .map((l) => l.replace(/#.*/, "").trim())
        .filter(Boolean)
    : [];
const slugs = [
  ...new Set([...fromFile, ...args.filter((a, i) => !a.startsWith("--") && (fileIdx < 0 || i !== fileIdx + 1))]),
];
if (slugs.length === 0) throw new Error("Nessuno spot indicato.");

assertSafeTarget();
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data: spots, error } = await supabase.from("spots").select("id, slug, name, archived_at").in("slug", slugs);
if (error) throw error;
const missing = slugs.filter((s) => !spots.some((r) => r.slug === s));
if (missing.length > 0) throw new Error(`Codici inesistenti: ${missing.join(", ")}`);

const toChange = spots.filter((s) => (reactivate ? s.archived_at !== null : s.archived_at === null));
const verb = reactivate ? "da riattivare" : "da archiviare";
console.log(`Spot indicati: ${spots.length}; ${verb}: ${toChange.length}; già a posto: ${spots.length - toChange.length}`);
for (const s of toChange) console.log(`  - ${s.name} (${s.slug})`);

if (!write) {
  console.log("\nProva a vuoto: nessuna modifica. Per applicare aggiungi --scrivi.");
  process.exit(0);
}
if (toChange.length === 0) process.exit(0);

const { error: upd, count } = await supabase
  .from("spots")
  .update({ archived_at: reactivate ? null : new Date().toISOString() }, { count: "exact" })
  .in(
    "id",
    toChange.map((s) => s.id),
  );
if (upd) throw upd;
console.log(`\n${reactivate ? "Riattivati" : "Archiviati"}: ${count}.`);
