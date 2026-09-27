/**
 * Temporali dal codice meteo WMO di Open-Meteo (`weather_code`):
 * 95 = temporale, 96 / 99 = temporale con grandine (lieve / forte).
 *
 * È un AVVISO, non un giudizio: il semaforo dello spot non cambia e le
 * finestre migliori non lo considerano (scelto con l'utente, 2026-09-27).
 */
export function isThunderstorm(code: number | null | undefined): boolean {
  return code === 95 || code === 96 || code === 99;
}

export function hasHail(code: number | null | undefined): boolean {
  return code === 96 || code === 99;
}

/** Ore dopo quella scelta in cui un temporale fa scattare l'avviso "in arrivo". */
export const THUNDER_LOOKAHEAD_HOURS = 6;

export type ThunderAlert = {
  /** "now" = temporale proprio all'ora scelta; "soon" = nelle ore successive. */
  kind: "now" | "soon";
  /** Offset (dall'ora scelta) della prima e dell'ultima ora con temporale nel blocco. */
  fromOffset: number;
  toOffset: number;
  hail: boolean;
};

/**
 * `codes[i]` = codice meteo dell'ora scelta + i (i = 0..THUNDER_LOOKAHEAD_HOURS).
 * Restituisce il PRIMO blocco continuo di ore con temporale, o null.
 */
export function thunderAlert(codes: (number | null)[]): ThunderAlert | null {
  const first = codes.findIndex(isThunderstorm);
  if (first < 0 || first > THUNDER_LOOKAHEAD_HOURS) return null;
  let last = first;
  while (last + 1 < codes.length && last + 1 <= THUNDER_LOOKAHEAD_HOURS && isThunderstorm(codes[last + 1])) last++;
  return {
    kind: first === 0 ? "now" : "soon",
    fromOffset: first,
    toOffset: last,
    hail: codes.slice(first, last + 1).some(hasHail),
  };
}
