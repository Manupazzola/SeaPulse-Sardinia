/**
 * Controllo anti-errore per gli script che scrivono sul DB: dice a quale progetto Supabase
 * stanno per collegarsi e si ferma se è la produzione e non è stato chiesto esplicitamente.
 *
 * - dev:        npx tsx --env-file=.env.development.local scripts/...
 * - produzione: SEAPULSE_ALLOW_PROD=1 npx tsx --env-file=.env.local scripts/...
 * - su GitHub Actions (pipeline vera) il controllo lascia passare: stampa solo il progetto.
 */
const PROD_REF = "ynpietibzxfbfugmjenl";
const DEV_REF = "juheadgkntdquttaiymd";

export type SupabaseTarget = { ref: string; label: "PRODUZIONE" | "dev" | "sconosciuto" };

export function supabaseTarget(url: string | undefined): SupabaseTarget {
  const host = url ? URL.parse(url)?.hostname : undefined;
  const ref = host?.split(".")[0] ?? "";
  if (ref === PROD_REF) return { ref, label: "PRODUZIONE" };
  if (ref === DEV_REF) return { ref, label: "dev" };
  return { ref, label: "sconosciuto" };
}

/** Stampa il progetto di destinazione; lancia un errore se è la produzione senza permesso. */
export function assertSafeTarget(env: Record<string, string | undefined> = process.env): SupabaseTarget {
  const target = supabaseTarget(env.NEXT_PUBLIC_SUPABASE_URL);
  if (!target.ref) throw new Error("NEXT_PUBLIC_SUPABASE_URL mancante: nessun progetto Supabase di destinazione.");
  console.error(`Supabase: ${target.label} (${target.ref})`);
  const allowed = env.GITHUB_ACTIONS === "true" || env.SEAPULSE_ALLOW_PROD === "1";
  if (target.label === "PRODUZIONE" && !allowed) {
    throw new Error(
      "Stai per usare il DB di PRODUZIONE. Per il dev: --env-file=.env.development.local. " +
        "Se è voluto: SEAPULSE_ALLOW_PROD=1.",
    );
  }
  return target;
}
