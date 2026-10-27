/**
 * Pioggia forte / intensa dai mm previsti nell'ora (`precipitation_mm`, = mm/h).
 *
 * Soglie dell'autore (istruttore, 2026-10-27): forte ≥ 8 mm/h, intensa ≥ 10 mm/h.
 * La pioggerella non conta (surfando può essere piacevole).
 *
 * È un AVVISO, non un giudizio, come i temporali: il semaforo non cambia, le
 * finestre migliori non lo considerano, ed è aperto a tutti (non dietro login).
 */
export const HEAVY_RAIN_MM_H = 8;
/**
 * "Pioggia prevista" (consiglio, non avviso): solo se è abbastanza sicura, cioè
 * almeno LIGHT_RAIN_MIN_HOURS ore di fila a ≥ LIGHT_RAIN_MM_H mm/h. I dati non
 * hanno una probabilità (`precipitation_probability_pct` non è mai riempita),
 * quindi la "sicurezza" è la persistenza: esclude spruzzi isolati e rumore del
 * modello. Scelta dell'autore (27/10): "2 ore di fila ≥ 0,3 mm/h".
 */
export const LIGHT_RAIN_MM_H = 0.3;
export const LIGHT_RAIN_MIN_HOURS = 2;
export const VERY_HEAVY_RAIN_MM_H = 10;

/** Ore dopo quella scelta in cui la pioggia forte fa scattare l'avviso "in arrivo". */
export const RAIN_LOOKAHEAD_HOURS = 6;

export type RainLevel = "light" | "heavy" | "very-heavy";

export function rainLevel(mmPerHour: number | null | undefined): RainLevel | null {
  if (mmPerHour === null || mmPerHour === undefined) return null;
  if (mmPerHour >= VERY_HEAVY_RAIN_MM_H) return "very-heavy";
  if (mmPerHour >= HEAVY_RAIN_MM_H) return "heavy";
  return null;
}

export type RainAlert = {
  /** "now" = pioggia proprio all'ora scelta; "soon" = nelle ore successive. */
  kind: "now" | "soon";
  /** Offset (dall'ora scelta) della prima e dell'ultima ora del blocco. */
  fromOffset: number;
  toOffset: number;
  /** Livello massimo raggiunto nel blocco. */
  level: RainLevel;
};

function firstBlock(mm: (number | null)[], isRain: (v: number | null) => boolean) {
  const first = mm.findIndex(isRain);
  if (first < 0 || first > RAIN_LOOKAHEAD_HOURS) return null;
  let last = first;
  while (last + 1 < mm.length && last + 1 <= RAIN_LOOKAHEAD_HOURS && isRain(mm[last + 1])) last++;
  return { first, last, kind: first === 0 ? ("now" as const) : ("soon" as const) };
}

/**
 * `mm[i]` = mm previsti nell'ora scelta + i (i = 0..RAIN_LOOKAHEAD_HOURS).
 * Restituisce il PRIMO blocco continuo di ore sopra soglia forte, o null.
 */
export function rainAlert(mm: (number | null)[]): RainAlert | null {
  const b = firstBlock(mm, (v) => rainLevel(v) !== null);
  if (!b) return null;
  const veryHeavy = mm.slice(b.first, b.last + 1).some((v) => rainLevel(v) === "very-heavy");
  return { kind: b.kind, fromOffset: b.first, toOffset: b.last, level: veryHeavy ? "very-heavy" : "heavy" };
}

/**
 * Come `rainAlert` ma per la pioggia "sicura": il primo blocco di almeno
 * LIGHT_RAIN_MIN_HOURS ore consecutive a ≥ LIGHT_RAIN_MM_H, livello sempre "light".
 */
export function lightRainNotice(mm: (number | null)[]): RainAlert | null {
  const isRain = (v: number | null) => v !== null && v >= LIGHT_RAIN_MM_H;
  for (let start = 0; start <= RAIN_LOOKAHEAD_HOURS; start++) {
    if (!isRain(mm[start])) continue;
    let end = start;
    while (end + 1 < mm.length && end + 1 <= RAIN_LOOKAHEAD_HOURS && isRain(mm[end + 1])) end++;
    if (end - start + 1 >= LIGHT_RAIN_MIN_HOURS) {
      return { kind: start === 0 ? "now" : "soon", fromOffset: start, toOffset: end, level: "light" };
    }
    start = end;
  }
  return null;
}
