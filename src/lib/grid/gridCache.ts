/**
 * Cache in memoria del server per le griglie Open-Meteo (meteo e onde).
 *
 * Le griglie sono ~170 punti ciascuna e Open-Meteo conta OGNI punto come una
 * richiesta sul limite giornaliero: scaricarle dal browser di ogni utente
 * esauriva il limite in poche decine di aperture (è successo in sviluppo).
 * Ora le scarica solo il server, al massimo una volta per `ttlMs`; davanti
 * c'è anche la cache CDN di Vercel (vedi le route in src/app/api/grid).
 *
 * - Richieste concorrenti mentre si scarica aspettano lo stesso download.
 * - Se Open-Meteo fallisce (429, rete) si serve l'ultima griglia buona finché
 *   non è più vecchia di `maxStaleMs`: meglio un'ora fa che una mappa vuota.
 */
type Entry = { value: unknown; fetchedAt: number };

const entries = new Map<string, Entry>();
const inflight = new Map<string, Promise<Entry>>();

export type CachedGrid<T> = { value: T; ageMs: number };

export async function cachedGrid<T>(
  key: string,
  ttlMs: number,
  maxStaleMs: number,
  load: () => Promise<T>,
  now: () => number = Date.now,
): Promise<CachedGrid<T>> {
  const hit = entries.get(key);
  if (hit && now() - hit.fetchedAt < ttlMs) return { value: hit.value as T, ageMs: now() - hit.fetchedAt };

  let pending = inflight.get(key);
  if (!pending) {
    pending = load()
      .then((value) => {
        const entry = { value, fetchedAt: now() };
        entries.set(key, entry);
        return entry;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, pending);
  }

  try {
    const entry = await pending;
    return { value: entry.value as T, ageMs: now() - entry.fetchedAt };
  } catch (e) {
    if (hit && now() - hit.fetchedAt < maxStaleMs) return { value: hit.value as T, ageMs: now() - hit.fetchedAt };
    throw e;
  }
}

/** Solo per i test. */
export function clearGridCache() {
  entries.clear();
  inflight.clear();
}
