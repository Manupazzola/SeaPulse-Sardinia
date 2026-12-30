/**
 * Turni della pipeline: due al giorno, da quando le corse 00 e 12 UTC sono pubblicate
 * (la più lenta, ECMWF, è pronta alle 07:37 e alle 19:37: misurato il 30/12/2026).
 * Il giro può essere chiamato molte volte (sveglia esterna + cron di GitHub, che parte
 * con ore di ritardo): lavora solo la prima chiamata utile di ogni turno.
 *
 * Senza import: scripts/forecast/gate.mts lo esegue con Node, prima di `npm ci`.
 */
export const SLOT_STARTS_UTC_MIN = [8 * 60 + 15, 20 * 60 + 15] as const;

const DAY_MS = 86_400_000;

/** Inizio (ms UTC) del turno in corso. */
export function currentSlotStart(nowMs: number): number {
  const midnight = Math.floor(nowMs / DAY_MS) * DAY_MS;
  const starts = [-1, 0].flatMap((day) => SLOT_STARTS_UTC_MIN.map((min) => midnight + day * DAY_MS + min * 60_000));
  return Math.max(...starts.filter((s) => s <= nowMs));
}

/**
 * Serve un giro? Sì se l'ultimo giro buono (`generatedAt` di status.json, scritto per ultimo
 * e solo a giro riuscito) è di un turno precedente, oppure se non si riesce a leggerlo.
 */
export function shouldRun(generatedAt: string | null | undefined, nowMs: number): boolean {
  const last = generatedAt ? Date.parse(generatedAt) : NaN;
  if (Number.isNaN(last) || last > nowMs) return true;
  return last < currentSlotStart(nowMs);
}
