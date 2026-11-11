import { intlLocale, t } from "@/lib/i18n/t";

/**
 * Ore di previsione navigabili da adesso: 7 giorni (scelto con l'utente,
 * 2026-09-27). La pipeline produce 8 giorni da mezzanotte UTC:
 * a qualunque ora del giorno "adesso + 168h" ci sta dentro.
 */
export const FORECAST_HOURS = 168;

/**
 * Fuso in cui MOSTRARE le ore all'utente. Dati, chiavi e calcoli restano in
 * UTC (timestamp orari esatti in DB e nelle griglie): solo le etichette
 * passano all'ora italiana, che Intl gestisce da sola tra ora legale e solare.
 * Prima tutto era mostrato in UTC: d'estate 2 ore indietro rispetto all'ora vera.
 */
export const APP_TIME_ZONE = "Europe/Rome";

const hourInZone = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: APP_TIME_ZONE });
const dayKeyInZone = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: APP_TIME_ZONE });
const weekdayInZone = new Intl.DateTimeFormat(intlLocale(), { weekday: "short", timeZone: APP_TIME_ZONE });
const dayNumberInZone = new Intl.DateTimeFormat(intlLocale(), { day: "numeric", timeZone: APP_TIME_ZONE });
const timeInZone = new Intl.DateTimeFormat(intlLocale(), { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE });

/** Giorno di calendario in ora italiana, "YYYY-MM-DD". */
function dayKey(date: Date): string {
  return dayKeyInZone.format(date);
}

/** Offset (1..max) in cui inizia un nuovo giorno in ora italiana: le tacche dello slider. */
export function dayStartOffsets(max: number = FORECAST_HOURS, now: Date = new Date()): number[] {
  const out: number[] = [];
  for (let h = 1; h < max; h++) {
    if (Number(hourInZone.format(hourOffsetToDate(h, now))) === 0) out.push(h);
  }
  return out;
}

/** Giorno di calendario sotto lo slider: da `start` (compreso) a `end` (escluso), con l'etichetta breve. */
export type DaySegment = {
  start: number;
  end: number;
  /** "Oggi", "gio 17"… (vuoto se il tratto è troppo corto). */
  label: string;
  /** Solo il giorno della settimana ("gio"), per gli schermi stretti; "Oggi" resta. */
  short: string;
};

/**
 * I giorni coperti dallo slider (ora italiana), per scrivere "Oggi gio ven…"
 * sotto la traccia: ogni segmento va da una mezzanotte all'altra, il primo
 * parte da adesso e l'ultimo finisce a `max`. Etichette: "Oggi", poi il
 * giorno della settimana breve. Un pezzo di giorno più corto di `minHours`
 * resta senza etichetta (non ci starebbe).
 */
export function daySegments(max: number = FORECAST_HOURS, now: Date = new Date(), minHours = 6): DaySegment[] {
  const starts = [0, ...dayStartOffsets(max, now), max];
  const out: DaySegment[] = [];
  for (let i = 0; i < starts.length - 1; i++) {
    const start = starts[i];
    const end = starts[i + 1];
    const fits = end - start >= minHours;
    const label = fits ? formatDayLabel(start, now) : "";
    const short = fits ? formatWeekdayLabel(start, now) : "";
    out.push({ start, end, label, short });
  }
  return out;
}

/** Inizio dell'ora UTC corrente (i dati in cache sono su timestamp orari esatti). */
export function currentHourStart(now: Date = new Date()): Date {
  const d = new Date(now);
  d.setUTCMinutes(0, 0, 0);
  return d;
}

/**
 * Ora corrispondente a `offset` ore da adesso (0-FORECAST_HOURS, come lo slider della HOME).
 * Aritmetica in millisecondi, non `setUTCHours(h+offset)`: quel setter TRONCA
 * la parte frazionaria (8.25 diventa 8), il che romperebbe silenziosamente gli
 * offset frazionari usati da bestWindow.ts (buffer di 15min = 0,25h).
 */
export function hourOffsetToDate(offset: number, now: Date = new Date()): Date {
  return new Date(currentHourStart(now).getTime() + offset * 3600_000);
}

export function hourOffsetToTimestamp(offset: number, now: Date = new Date()): string {
  return hourOffsetToDate(offset, now).toISOString();
}

/** Solo il giorno (ora italiana), es. "Oggi" / "ven 18" — per i separatori di giornata. */
export function formatDayLabel(offset: number, now: Date = new Date()): string {
  const date = hourOffsetToDate(offset, now);
  if (dayKey(date) === dayKey(now)) return t("common.today");
  return `${weekdayInZone.format(date)} ${dayNumberInZone.format(date)}`;
}

/** Solo il giorno della settimana breve (ora italiana), "Oggi" per oggi, es. "ven". */
export function formatWeekdayLabel(offset: number, now: Date = new Date()): string {
  const date = hourOffsetToDate(offset, now);
  if (dayKey(date) === dayKey(now)) return t("common.today");
  return weekdayInZone.format(date);
}

/** Solo l'orario (ora italiana), es. "14:00" — usato dove il giorno è già nell'intestazione. */
export function formatTimeLabel(offset: number, now: Date = new Date()): string {
  return timeInZone.format(hourOffsetToDate(offset, now));
}

/** Orario (ora italiana) di un istante in millisecondi, es. "07:12". */
export function formatClock(ms: number): string {
  return timeInZone.format(new Date(ms));
}

/** Giorno di calendario italiano ("YYYY-MM-DD") dell'ora `offset`. */
export function italianDayKey(offset: number, now: Date = new Date()): string {
  return dayKey(hourOffsetToDate(offset, now));
}

/**
 * Etichetta breve per lo slider (ora italiana), es. "Oggi 14:00" / "dom 08:00".
 * Giorno e orario sempre nello STESSO fuso: calcolare il giorno in un fuso e
 * l'ora in un altro aveva già dato "sab 22:15 – sab 10:45" su una finestra a
 * cavallo della mezzanotte.
 */
export function formatHourLabel(offset: number, now: Date = new Date()): string {
  const date = hourOffsetToDate(offset, now);
  const weekday = dayKey(date) === dayKey(now) ? t("common.today") : weekdayInZone.format(date);
  return `${weekday} ${timeInZone.format(date)}`;
}
