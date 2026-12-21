/**
 * Passo della pipeline previsioni dopo il motore: notifiche push sugli spot preferiti
 * (decisioni dell'autore del 02/12, regole in src/lib/alerts/rules.ts).
 * Comodità, non sicurezza: se fallisce, il giro resta valido (nel workflow è continue-on-error).
 *
 * Legge iscrizioni (push_subscriptions), preferiti (favorite_spots), semafori dei prossimi
 * giorni (forecast_risk) e registro (push_alerts_sent); il calcolo è in src/lib/alerts/plan.ts.
 * Manda una notifica per utente e spot a tutti i suoi dispositivi; il registro si aggiorna solo
 * se almeno un dispositivo l'ha ricevuta (altrimenti si riprova al giro dopo). Le iscrizioni
 * scadute (404/410 dal servizio push) si cancellano. Nei log solo conteggi: niente utenti,
 * niente indirizzi dei dispositivi.
 *
 * Chiave VAPID privata: solo il segreto GitHub VAPID_PRIVATE_KEY (mai in file o log).
 * Uso locale, senza mandare né scrivere nulla:
 *   npx tsx --env-file=.env.development.local scripts/forecast/notify.mts --dry-run
 */
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { assertSafeTarget } from "../lib/supabaseTarget";
import type { Database } from "../../src/lib/supabase/database.types";
import { ALERT_DAYS_AHEAD } from "../../src/lib/alerts/rules";
import { hourStart } from "../../src/lib/alerts/windows";
import { planAlerts, type RiskRow, type SentRow } from "../../src/lib/alerts/plan";
import { SURF_LEVELS } from "../../src/lib/home/surfLevel";
import { VAPID_PUBLIC_KEY } from "../../src/lib/push/vapidPublicKey";

const dryRun = process.argv.includes("--dry-run");
assertSafeTarget();
const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const HOUR_MS = 3_600_000;
const PAGE = 1000; // limite predefinito di righe per risposta di PostgREST
/** Una notifica non consegnata entro un giro della pipeline (12 h) è vecchia: il servizio push la butta. */
const TTL_SECONDS = 12 * 3600;
/** Righe del registro tenute dopo la fine della finestra (solo per capire cosa è successo). */
const KEEP_SENT_DAYS = 7;
/** Contatto chiesto dal protocollo VAPID ai servizi push: il sito, non una persona. */
const VAPID_SUBJECT = "https://sea-pulse.vercel.app";

const privateKey = process.env.VAPID_PRIVATE_KEY;
if (!dryRun) {
  if (!privateKey) throw new Error("VAPID_PRIVATE_KEY mancante: senza la chiave privata non si può mandare nulla.");
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, privateKey);
}

async function pages<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, what: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error || !data) throw new Error(`${what}: ${error?.message}`);
    out.push(...data);
    if (data.length < PAGE) return out;
  }
}

const nowMs = Date.now();
const nowIso = new Date(nowMs).toISOString();

// 0. Registro vecchio: prima di tutto, perché le uscite anticipate qui sotto (nessun
//    dispositivo, nessun preferito) non lo lascino crescere. Il giro non legge mai finestre
//    già finite (passo 3), quindi cancellarle non cambia gli avvisi.
if (!dryRun) {
  const { error: cleanError, count } = await supabase
    .from("push_alerts_sent")
    .delete({ count: "exact" })
    .lt("end_at", new Date(nowMs - KEEP_SENT_DAYS * 24 * HOUR_MS).toISOString());
  if (cleanError) throw new Error(`push_alerts_sent pulizia: ${cleanError.message}`);
  console.log(`Registro avvisi: ${count ?? 0} righe vecchie cancellate`);
}

// 1. Dispositivi iscritti: senza nessuno, niente da fare.
const subscriptions = await pages(
  (a, b) => supabase.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth, failures").order("id").range(a, b),
  "push_subscriptions",
);
const subscribedUsers = new Set(subscriptions.map((s) => s.user_id));
console.log(`Iscrizioni: ${subscriptions.length} dispositivi, ${subscribedUsers.size} utenti`);
if (subscriptions.length === 0) process.exit(0);

// 2. Preferiti di chi è iscritto, spot e semafori dall'ora in corso ai prossimi giorni.
const userIds = [...subscribedUsers];
const allFavorites = (
  await pages(
    (a, b) => supabase.from("favorite_spots").select("user_id, spot_id").in("user_id", userIds).order("user_id").order("spot_id").range(a, b),
    "favorite_spots",
  )
).map((f) => ({ userId: f.user_id, spotId: f.spot_id }));
const favoriteSpotIds = [...new Set(allFavorites.map((f) => f.spotId))];
console.log(`Preferiti: ${allFavorites.length} su ${favoriteSpotIds.length} spot`);
if (favoriteSpotIds.length === 0) process.exit(0);

// Solo spot attivi: un archiviato (0032) non manda avvisi, il preferito resta nel DB.
const { data: spots, error: spotsError } = await supabase
  .from("spots")
  .select("id, name, slug, lat, lng")
  .in("id", favoriteSpotIds)
  .is("archived_at", null);
if (spotsError || !spots) throw new Error(`spots: ${spotsError?.message}`);
const spotIds = spots.map((s) => s.id);
const activeIds = new Set(spotIds);
const favorites = allFavorites.filter((f) => activeIds.has(f.spotId));
if (favorites.length < allFavorites.length) console.log(`Preferiti su spot archiviati, saltati: ${allFavorites.length - favorites.length}`);
if (spotIds.length === 0) process.exit(0);

const from = hourStart(nowMs);
const to = from + ALERT_DAYS_AHEAD * 24 * HOUR_MS;
const risk: RiskRow[] = (
  await pages(
    (a, b) =>
      supabase
        .from("forecast_risk")
        .select("id, spot_id, level_code, forecast_time, color, is_missing")
        .eq("sport_id", "surf")
        .in("spot_id", spotIds)
        .in("level_code", [...SURF_LEVELS])
        .gte("forecast_time", new Date(from).toISOString())
        .lt("forecast_time", new Date(to).toISOString())
        .order("id")
        .range(a, b),
    "forecast_risk",
  )
).flatMap((r) => (r.spot_id === null ? [] : [{ ...r, spot_id: r.spot_id }]));

// 3. Registro: finestre segnalate ancora aperte e non finite.
const sent: SentRow[] = (
  await pages(
    (a, b) =>
      supabase
        .from("push_alerts_sent")
        .select("id, user_id, spot_id, start_at, end_at, color")
        .is("closed_at", null)
        .gt("end_at", new Date(from).toISOString())
        .in("user_id", userIds)
        .order("id")
        .range(a, b),
    "push_alerts_sent",
  )
).map((s) => ({
  id: s.id,
  userId: s.user_id,
  spotId: s.spot_id,
  startMs: Date.parse(s.start_at),
  endMs: Date.parse(s.end_at),
  color: s.color === "verde" ? "verde" : "giallo",
}));

const tasks = planAlerts({ favorites, subscribedUsers, spots, risk, sent, nowMs });
const toSend = tasks.filter((t) => t.payload);
console.log(`Semafori letti: ${risk.length} righe. Da notificare: ${toSend.length}; solo registro: ${tasks.length - toSend.length}`);

if (dryRun) {
  for (const t of toSend) console.log(`  [prova] ${t.payload!.title} — ${t.payload!.body.replace(/\n/g, " / ")}`);
  process.exit(0);
}

// 4. Invio e registro.
const subsByUser = Map.groupBy(subscriptions, (s) => s.user_id);
const gone = new Set<number>();
const failed = new Map<number, number>(); // id → fallimenti di fila
const delivered = new Set<number>();
let notified = 0;

for (const task of tasks) {
  if (task.payload) {
    let ok = 0;
    for (const sub of subsByUser.get(task.userId) ?? []) {
      if (gone.has(sub.id)) continue;
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(task.payload),
          { TTL: TTL_SECONDS, urgency: "normal", topic: task.payload.tag, timeout: 15_000 },
        );
        ok++;
        delivered.add(sub.id);
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.add(sub.id);
        else failed.set(sub.id, (failed.get(sub.id) ?? sub.failures) + 1);
        console.error(`Invio non riuscito (stato ${status ?? "rete"})`);
      }
    }
    if (ok === 0) continue; // nessun dispositivo l'ha avuta: registro invariato, si riprova al giro dopo
    notified++;
  }

  const { diff } = task;
  if (diff.inserts.length > 0) {
    const { error } = await supabase.from("push_alerts_sent").insert(
      diff.inserts.map((w) => ({
        user_id: task.userId,
        spot_id: task.spotId,
        start_at: new Date(w.startMs).toISOString(),
        end_at: new Date(w.endMs).toISOString(),
        color: w.color,
      })),
    );
    if (error) throw new Error(`push_alerts_sent insert: ${error.message}`);
  }
  for (const u of diff.updates) {
    const { error } = await supabase
      .from("push_alerts_sent")
      .update({ start_at: new Date(u.window.startMs).toISOString(), end_at: new Date(u.window.endMs).toISOString(), color: u.color, updated_at: nowIso })
      .eq("id", u.id);
    if (error) throw new Error(`push_alerts_sent update: ${error.message}`);
  }
  if (diff.closes.length > 0) {
    const { error } = await supabase.from("push_alerts_sent").update({ closed_at: nowIso, updated_at: nowIso }).in("id", diff.closes);
    if (error) throw new Error(`push_alerts_sent close: ${error.message}`);
  }
}

// 5. Stato dei dispositivi: scaduti via, gli altri con l'esito dell'ultimo invio.
if (gone.size > 0) {
  const { error } = await supabase.from("push_subscriptions").delete().in("id", [...gone]);
  if (error) throw new Error(`push_subscriptions delete: ${error.message}`);
}
if (delivered.size > 0) {
  const { error } = await supabase.from("push_subscriptions").update({ last_sent_at: nowIso, failures: 0 }).in("id", [...delivered]);
  if (error) throw new Error(`push_subscriptions update: ${error.message}`);
}
for (const [id, failures] of failed) {
  if (delivered.has(id)) continue;
  const { error } = await supabase.from("push_subscriptions").update({ failures }).eq("id", id);
  if (error) throw new Error(`push_subscriptions failures: ${error.message}`);
}

console.log(
  `Notifiche: ${notified}/${toSend.length} consegnate ad almeno un dispositivo. ` +
    `Dispositivi: ${delivered.size} ok, ${failed.size} con errore, ${gone.size} scaduti e tolti.`,
);
