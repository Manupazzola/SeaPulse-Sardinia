/**
 * Nomi pubblici vecchi presi dall'email (decisione dell'autore, 19/12/2026): chi ha ancora
 * come nome pubblico ESATTAMENTE la parte dell'email prima della @ (il default messo fino al
 * fix del 18/12) diventa "Surfista NNNN", lo stesso nome che oggi ricevono i nuovi utenti
 * senza nome Google. Chi l'ha cambiato a mano lo tiene.
 *
 * Senza --scrivi conta e basta. Non stampa mai nomi né email, solo numeri.
 *
 *   npx tsx --env-file=.env.development.local scripts/rename-email-display-names.mts [--scrivi]
 * Produzione: SEAPULSE_ALLOW_PROD=1 e --env-file=.env.local (vedi scripts/lib/supabaseTarget.ts).
 */
import { createClient, type User } from "@supabase/supabase-js";
import { assertSafeTarget } from "./lib/supabaseTarget";
import { isEmailDerivedName, numberedDisplayName } from "../src/lib/account/displayName";

const write = process.argv.includes("--scrivi");

assertSafeTarget();
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function allUsers(): Promise<User[]> {
  const users: User[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...data.users);
    if (data.users.length < 1000) return users;
  }
}

const emailById = new Map((await allUsers()).map((u) => [u.id, u.email]));

const { data: profiles, error } = await supabase.from("profiles").select("user_id, display_name");
if (error) throw error;

const toRename = profiles.filter((p) => isEmailDerivedName(p.display_name, emailById.get(p.user_id)));
// solo per informazione: simili all'email ma non identici (maiuscole diverse) → restano come sono
const similarKept = profiles.filter((p) => {
  const local = emailById.get(p.user_id)?.split("@")[0];
  return !!local && p.display_name !== local && p.display_name.toLowerCase() === local.toLowerCase();
});

console.log(`Utenti con account: ${emailById.size}`);
console.log(`Profili: ${profiles.length}`);
console.log(`Nome pubblico identico alla parte prima della @ (da rinominare): ${toRename.length}`);
console.log(`Simili ma non identici (es. maiuscole), restano come sono: ${similarKept.length}`);

if (!write) {
  console.log("\nProva a vuoto: nessuna modifica. Per rinominare aggiungi --scrivi.");
  process.exit(0);
}

let done = 0;
for (const p of toRename) {
  // .eq sul nome vecchio: se nel frattempo l'utente l'ha cambiato, non si tocca
  const { error: upd, count } = await supabase
    .from("profiles")
    .update({ display_name: numberedDisplayName(p.user_id), updated_at: new Date().toISOString() }, { count: "exact" })
    .eq("user_id", p.user_id)
    .eq("display_name", p.display_name);
  if (upd) throw upd;
  done += count ?? 0;
}
console.log(`\nRinominati: ${done} di ${toRename.length}.`);
