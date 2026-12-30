/** Attese tra i tentativi: 4 in tutto, circa 45 secondi al massimo. */
export const RETRY_WAITS_MS = [2_000, 8_000, 30_000] as const;
/** Una richiesta che non risponde entro questo tempo conta come errore di rete. */
export const REQUEST_TIMEOUT_MS = 60_000;

const TEMPORARY_STATUS = new Set([408, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524]);

type Options = {
  fetch?: typeof fetch;
  waitsMs?: readonly number[];
  sleep?: (ms: number) => Promise<void>;
};

/**
 * `fetch` che riprova su rete caduta, tempo scaduto ed errori temporanei del server.
 * I giri del 23 e del 27/12/2026 sono falliti per un solo "fetch failed" in mezzo a
 * migliaia di righe. Da usare SOLO dove ripetere la richiesta è innocuo (letture,
 * upsert con chiave, cancellazioni, upload con upsert): non per gli insert di notify.mts.
 */
export function retryingFetch({
  fetch: baseFetch = fetch,
  waitsMs = RETRY_WAITS_MS,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}: Options = {}): typeof fetch {
  return async (input, init) => {
    for (let attempt = 0; ; attempt++) {
      const wait = waitsMs[attempt];
      let reason: string;
      try {
        const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
        const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
        const res = await baseFetch(input, { ...init, signal });
        if (!TEMPORARY_STATUS.has(res.status) || wait === undefined) return res;
        reason = `HTTP ${res.status}`;
        await res.body?.cancel();
      } catch (err) {
        if (init?.signal?.aborted || wait === undefined) throw err;
        reason = String(err);
      }
      console.log(`richiesta non riuscita (${reason}), tentativo ${attempt + 1}: riprovo tra ${wait / 1000} s`);
      await sleep(wait);
    }
  };
}
