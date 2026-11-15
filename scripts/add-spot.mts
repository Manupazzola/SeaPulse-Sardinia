/**
 * Inserisce o aggiorna gli spot dalle schede dell'autore (`COSE DA UMANO/Schede spot/*.txt`,
 * una per spot; i file che iniziano con "_" sono ignorati). Solo dati, nessuna modifica
 * allo schema; si può rilanciare (upsert per `codice`). Crea la cella della griglia se manca:
 * la pipeline la prende da sola al giro successivo.
 *
 * Scrive anche la copertura per direzione (`spots.swell_coverage`, migrazione 0027) dal CSV
 * `COSE DA UMANO/SeaPulse_copertura/_copertura_spot.csv`, abbinata per codice; per gli spot
 * della seconda consegna (15/11) valgono i fattori v2 di `_copertura_spot_v2_nuovi.csv`, e
 * dove `_punti_dati_onda_nuovi.csv` dice "cambia_nodo: sì" lo spot legge il MARE da quel nodo
 * (`spots.wave_grid_cell_id`, migrazione 0028; vedi `src/lib/spots/dataPointCsv.ts`). Il vento
 * resta sempre sulla cella a 0,1° dello spot.
 *
 * Senza --scrivi controlla soltanto (non serve il DB):
 *   npx tsx scripts/add-spot.mts                       tutte le schede
 *   npx tsx scripts/add-spot.mts "COSE DA UMANO/Schede spot/Scheda_spot_X.txt"
 * Scrittura sul dev:
 *   npx tsx --env-file=.env.development.local scripts/add-spot.mts <scheda> --scrivi
 * Produzione: SEAPULSE_ALLOW_PROD=1 e --env-file=.env.local (vedi scripts/lib/supabaseTarget.ts).
 */
import { existsSync, readdirSync, readFileSync } from "fs";
import { basename, join } from "path";
import { createClient } from "@supabase/supabase-js";
import { assertSafeTarget } from "./lib/supabaseTarget";
import { gridCellFor, parseSpotSheet, type SpotSheetRow } from "../src/lib/spots/spotSheet";
import { COVERAGE_CSV_PATH, COVERAGE_V2_CSV_PATH, parseCoverageCsv } from "../src/lib/spots/coverageCsv";
import { DATA_POINT_CSV_PATH, parseDataPointCsv, type DataPoint } from "../src/lib/spots/dataPointCsv";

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

// Copertura per direzione (spots.swell_coverage, migrazione 0027): dal CSV dell'autore,
// abbinata per codice. Spot senza riga nel CSV (o non calcolato) ⇒ null, cioè come prima.
// Senza il file la colonna non si tocca.
const coverage = existsSync(COVERAGE_CSV_PATH) ? parseCoverageCsv(readFileSync(COVERAGE_CSV_PATH, "utf8")) : null;
if (!coverage) console.error(`Manca "${COVERAGE_CSV_PATH}": la copertura degli spot non viene scritta.`);

// Seconda consegna: fattori v2 (riferiti al punto dati) e nodi da usare. I due file vanno
// insieme: un fattore v2 applicato a un nodo diverso dal suo darebbe un'onda sbagliata.
const coverageV2 = existsSync(COVERAGE_V2_CSV_PATH) ? parseCoverageCsv(readFileSync(COVERAGE_V2_CSV_PATH, "utf8")) : null;
const dataPoints: Map<string, DataPoint> = existsSync(DATA_POINT_CSV_PATH)
  ? parseDataPointCsv(readFileSync(DATA_POINT_CSV_PATH, "utf8"))
  : new Map();
if (coverage && coverageV2) for (const [slug, factors] of coverageV2.bySlug) coverage.bySlug.set(slug, factors);
for (const [slug, point] of dataPoints) {
  const node = coverageV2?.nodeBySlug.get(slug);
  if (!node || node.lat !== point.lat || node.lng !== point.lng) {
    throw new Error(`${slug}: il nodo dei punti dati (${point.lat}, ${point.lng}) non è quello della copertura v2.`);
  }
}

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
  const wave = dataPoints.get(result.row.slug);
  const covered = coverage?.bySlug.has(result.row.slug) ? "con copertura" : "senza copertura";
  const sea = wave ? `, mare dal punto dati dell'autore ${wave.lat} / ${wave.lng}` : "";
  console.log(`✓ ${basename(file)} → ${result.row.slug}, cella ${cell.lat} / ${cell.lng}${sea}, ${covered}`);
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

const cellId = async (slug: string, point: DataPoint): Promise<number> => {
  const cell = await supabase.from("grid_cells").upsert(point, { onConflict: "lat,lng" }).select("id").single();
  if (cell.error || !cell.data) throw new Error(`cella di ${slug}: ${cell.error?.message}`);
  return cell.data.id;
};

for (const row of valid) {
  const windCellId = await cellId(row.slug, gridCellFor(row.lat, row.lng));
  // mare da un altro nodo solo dove lo dice l'autore; altrimenti null = la cella del vento
  const wave = dataPoints.get(row.slug);
  const waveCellId = wave ? await cellId(row.slug, wave) : null;

  const spot = await supabase
    .from("spots")
    .upsert(
      {
        ...row,
        grid_cell_id: windCellId,
        wave_grid_cell_id: waveCellId,
        ...(coverage && { swell_coverage: coverage.bySlug.get(row.slug) ?? null }),
      },
      { onConflict: "slug" },
    )
    .select("id, slug, grid_cell_id, wave_grid_cell_id")
    .single();
  if (spot.error) throw new Error(`spot ${row.slug}: ${spot.error.message}`);
  console.log("scritto", spot.data);
}
