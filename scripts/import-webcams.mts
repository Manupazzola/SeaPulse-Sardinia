/**
 * Importa `data/webcams.json` nelle tabelle webcams e spot_webcams (migrazione 0034).
 * Il file è l'unica fonte: per aggiungere, correggere o togliere una cam si cambia il file
 * e si rilancia. Due lanci di fila con lo stesso file: il secondo non cambia niente.
 *
 *   npx tsx --env-file=.env.development.local scripts/import-webcams.mts [--scrivi]
 *
 * Senza --scrivi mostra solo cosa farebbe. Con un errore nel file non scrive niente.
 * Gli spot archiviati o nascosti si saltano; qui compare solo quanti sono, mai il nome.
 * Produzione: SEAPULSE_ALLOW_PROD=1 e --env-file=.env.local (vedi scripts/lib/supabaseTarget.ts).
 */
import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/supabase/database.types";
import { diffRows, parseWebcamData, resolveSpotLinks, WEBCAMS_JSON_PATH, type WebcamRow } from "../src/lib/webcams/webcamData";
import { assertSafeTarget } from "./lib/supabaseTarget";

const write = process.argv.includes("--scrivi");

function stopOn(errors: string[]) {
  if (errors.length === 0) return;
  console.error(`Errori (${errors.length}), non scrivo niente:\n${errors.map((e) => `  - ${e}`).join("\n")}`);
  process.exit(1);
}

const data = parseWebcamData(JSON.parse(readFileSync(WEBCAMS_JSON_PATH, "utf8")));
for (const d of data.discarded) console.log(`Scartata ${d.codice} (${d.reason}), con ${d.links} collegamenti.`);
stopOn(data.errors);

assertSafeTarget();
const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const [spots, cams, links] = await Promise.all([
  db.from("spots").select("id, slug, name, visibility, archived_at"),
  db.from("webcams").select("id, codice, nome, proprietario, url, lat, lng, tipo, frequenza, note_legali, termini_url, verificato_il"),
  db.from("spot_webcams").select("spot_id, webcam_id, distanza_km, copertura, nota_mare"),
]);
for (const { error } of [spots, cams, links]) if (error) throw error;

const { resolved, notPublic, errors } = resolveSpotLinks(data.links, spots.data!);
stopOn(errors);

type LinkRow = { spot_id: number; codice: string; distanza_km: number; copertura: string; nota_mare: string };
const codeById = new Map(cams.data!.map((c) => [c.id, c.codice]));
const linkKey = (l: LinkRow) => `${l.spot_id}:${l.codice}`;
const camDiff = diffRows<WebcamRow>(
  data.webcams,
  cams.data!,
  (w) => w.codice,
);
const linkDiff = diffRows<LinkRow>(
  resolved.map((l) => ({ spot_id: l.spotId, codice: l.webcam, distanza_km: l.distanza_km, copertura: l.copertura, nota_mare: l.nota_mare })),
  links.data!.map(({ webcam_id, ...l }) => ({ ...l, codice: codeById.get(webcam_id)! })),
  linkKey,
);

const count = (d: { added: unknown[]; changed: unknown[]; removed: unknown[] }) =>
  `${d.added.length} aggiunte, ${d.changed.length} modificate, ${d.removed.length} eliminate`;
console.log(`Nel file: ${data.webcams.length} cam, ${resolved.length} collegamenti su ${new Set(resolved.map((l) => l.spotId)).size} spot.`);
console.log(`Cam: ${count(camDiff)}. Collegamenti: ${count(linkDiff)}.`);
if (notPublic > 0) console.log(`Collegamenti saltati perché lo spot non è pubblico: ${notPublic}.`);

if (!write) {
  console.log("\nProva a vuoto: nessuna modifica. Per applicare aggiungi --scrivi.");
  process.exit(0);
}

const camUpserts = [...camDiff.added, ...camDiff.changed];
if (camUpserts.length > 0) {
  const now = new Date().toISOString();
  const { error } = await db.from("webcams").upsert(camUpserts.map((w) => ({ ...w, updated_at: now })), { onConflict: "codice" });
  if (error) throw error;
}
const { data: saved, error: savedError } = await db.from("webcams").select("id, codice");
if (savedError) throw savedError;
const idByCode = new Map(saved.map((c) => [c.codice, c.id]));

const linkUpserts = [...linkDiff.added, ...linkDiff.changed].map(({ codice, ...l }) => ({ ...l, webcam_id: idByCode.get(codice)! }));
if (linkUpserts.length > 0) {
  const { error } = await db.from("spot_webcams").upsert(linkUpserts, { onConflict: "spot_id,webcam_id" });
  if (error) throw error;
}
for (const l of linkDiff.removed) {
  const { error } = await db.from("spot_webcams").delete().eq("spot_id", l.spot_id).eq("webcam_id", idByCode.get(l.codice)!);
  if (error) throw error;
}
if (camDiff.removed.length > 0) {
  const { error } = await db.from("webcams").delete().in("codice", camDiff.removed.map((w) => w.codice));
  if (error) throw error;
}
console.log("Scritto.");
