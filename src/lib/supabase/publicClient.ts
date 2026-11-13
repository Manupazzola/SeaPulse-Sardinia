import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/config/env";
import type { Database } from "./database.types";

/**
 * Tempo massimo per UNA richiesta di dati pubblici. Scaduto, la richiesta è
 * interrotta e la libreria riprova da sola (fino a 3 volte, con pause di
 * 1, 2 e 4 s): nel caso peggiore l'errore arriva dopo ~40 s, invece di un
 * caricamento infinito. Non è una soglia di sicurezza: solo pazienza di rete.
 */
export const PUBLIC_FETCH_TIMEOUT_MS = 8_000;

/**
 * `fetch` con un tempo massimo. Sul telefono una connessione può restare
 * "appesa" (app tornata dallo sfondo, cambio Wi-Fi/4G): senza limite la
 * richiesta non finisce mai e non dà nemmeno errore. Allo scadere lancia un
 * `TimeoutError` (non un `AbortError`: così la libreria lo considera un
 * guasto di rete e riprova). Un annullamento chiesto da chi chiama resta tale.
 */
export function fetchWithTimeout(fetchImpl: typeof fetch, timeoutMs: number): typeof fetch {
  return async (input, init) => {
    const controller = new AbortController();
    const outer = init?.signal;
    if (outer?.aborted) controller.abort(outer.reason);
    else outer?.addEventListener("abort", () => controller.abort(outer.reason), { once: true });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    try {
      return await fetchImpl(input, { ...init, signal: controller.signal });
    } catch (error) {
      if (!timedOut) throw error;
      const timeout = new Error(`Nessuna risposta entro ${timeoutMs / 1000} s`);
      timeout.name = "TimeoutError";
      throw timeout;
    } finally {
      clearTimeout(timer);
    }
  };
}

/** Costruisce il client pubblico (separato per i test: URL, chiave e `fetch` finti). */
export function buildPublicClient(
  url: string,
  anonKey: string,
  fetchImpl: typeof fetch,
  timeoutMs = PUBLIC_FETCH_TIMEOUT_MS,
): SupabaseClient<Database> {
  return createSupabaseClient<Database>(url, anonKey, {
    global: { fetch: fetchWithTimeout(fetchImpl, timeoutMs) },
    // Nessuna sessione: non legge i cookie dell'account, non rinnova token, non aspetta nessuno.
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "sb-seapulse-public" },
  });
}

let client: SupabaseClient<Database> | null = null;

/**
 * Client per i dati che chiunque può leggere (spot, zone, previsioni, soglie:
 * tabelle con policy "public read"), SENZA account.
 *
 * Perché esiste (bug "Carico la mappa…" sui telefoni, 13/11/2026): col client
 * normale ogni lettura aspetta prima la sessione dell'utente. Con l'accesso
 * fatto e il token scaduto (app riaperta dopo più di un'ora) parte il rinnovo
 * del token, e se quella richiesta resta appesa la lettura degli spot non
 * parte nemmeno: mappa ferma sul caricamento finché non si ricarica. I dati
 * per decidere se entrare in acqua non devono dipendere dall'account.
 *
 * Per tutto ciò che riguarda l'utente (profilo, recensioni, sessioni, diario)
 * resta `createClient()` di `./client`.
 */
export function createPublicClient(): SupabaseClient<Database> {
  client ??= buildPublicClient(env.supabaseUrl(), env.supabaseAnonKey(), (input, init) => fetch(input, init));
  return client;
}
