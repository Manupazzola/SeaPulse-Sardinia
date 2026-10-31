/**
 * Inserisce o aggiorna gli spot dalle schede dell'autore (`COSE DA UMANO/Schede spot/*.txt`,
 * una per spot; i file che iniziano con "_" sono ignorati). Solo dati, nessuna modifica
 * allo schema; si può rilanciare (upsert per `codice`). Crea la cella della griglia se manca:
 * la pipeline la prende da sola al giro successivo.
 *
 * Senza --scrivi controlla soltanto (non serve il DB):
 *   npx tsx scripts/add-spot.mts                       tutte le schede
 *   npx tsx scripts/add-spot.mts "COSE DA UMANO/Schede spot/Scheda_spot_X.txt"
 * Scrittura sul dev:
 *   npx tsx --env-file=.env.development.local scripts/add-spot.mts <scheda> --scrivi
 * Produzione: SEAPULSE_ALLOW_PROD=1 e --env-file=.env.local (vedi scripts/lib/supabaseTarget.ts).
 */
import { readdirSync, readFileSync } from "fs";
import { basename, join } from "path";
import { createClient } from "@supabase/supabase-js";
import { assertSafeTarget } from "./lib/supabaseTarget";
import { gridCellFor, parseSpotSheet, type SpotSheetRow } from "../src/lib/spots/spotSheet";

const SHEETS_DIR = "COSE DA UMANO/Schede spot";

const args = process.argv.slice(2);
const write = args.includes("--scrivi");
const files = args.filter((a) => a !== "--scrivi");
const sheets =
  files.length > 0
    ? files
    : readdirSync(SHEETS_DIR)
        .filter((f) => f.endsWith(".txt") && !f.startsWith("_"))
        .map((f) => join(SHEETS_DIR, f));
if (sheets.length === 0) throw new Error(`Nessuna scheda in "${SHEETS_DIR}".`);

const valid: SpotSheetRow[] = [];
let failed = 0;
for (const file of sheets) {
  const result = parseSpotSheet(readFileSync(file, "utf8"));
  if (!result.ok) {
    failed++;
    console.error(`✗ ${basename(file)}\n${result.errors.map((e) => `   - ${e}`).join("\n")}`);
    continue;
  }
  const cell = gridCellFor(result.row.lat, result.row.lng);
  console.log(`✓ ${basename(file)} → ${result.row.slug}, cella ${cell.lat} / ${cell.lng}`);
  console.log(JSON.stringify(result.row, null, 2));
  valid.push(result.row);
}

if (failed > 0) {
  console.error(`\n${failed} scheda/e da correggere: nessuno spot scritto.`);
  process.exit(1);
}
if (!write) {
  console.log("\nSolo controllo. Per scrivere sul DB aggiungi --scrivi (e --env-file=...).");
  process.exit(0);
}

assertSafeTarget();
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

for (const row of valid) {
  const cell = await supabase
    .from("grid_cells")
    .upsert(gridCellFor(row.lat, row.lng), { onConflict: "lat,lng" })
    .select("id")
    .single();
  if (cell.error || !cell.data) throw new Error(`cella di ${row.slug}: ${cell.error?.message}`);

  const spot = await supabase
    .from("spots")
    .upsert({ ...row, grid_cell_id: cell.data.id }, { onConflict: "slug" })
    .select("id, slug, grid_cell_id")
    .single();
  if (spot.error) throw new Error(`spot ${row.slug}: ${spot.error.message}`);
  console.log("scritto", spot.data);
}
