import { en } from "./en";
import { it, type MessageKey, type Messages } from "./it";

export type { MessageKey } from "./it";

/**
 * Lingue del catalogo. L'inglese (`en.ts`) è già scritto ma NON attivo:
 * l'interfaccia resta in italiano finché in Fase 9 non si decide come
 * scegliere la lingua (vedi `LOCALE` sotto).
 */
export type Locale = "it" | "en";

const CATALOGS: Record<Locale, Messages> = { it, en };
/** Formato di numeri, date e ore per ogni lingua (l'inglese con le convenzioni europee: 24 h, giorno prima del mese). */
const INTL_LOCALE: Record<Locale, string> = { it: "it-IT", en: "en-GB" };

/**
 * Lingua attiva. Unica per ora: per attivare l'inglese (Fase 9) si decide qui
 * come sceglierla (preferenza salvata, lingua del browser…) e si aggiorna
 * `<html lang>` in `src/app/layout.tsx`.
 */
export const LOCALE: Locale = "it";

/** Codice per `Intl` della lingua attiva (es. "it-IT"): da usare al posto di "it-IT" scritto a mano. */
export function intlLocale(locale: Locale = LOCALE): string {
  return INTL_LOCALE[locale];
}

const numberFormats = new Map<string, Intl.NumberFormat>();

function numberFormat(locale: Locale, minDigits: number, maxDigits: number): Intl.NumberFormat {
  const key = `${locale}:${minDigits}:${maxDigits}`;
  let fmt = numberFormats.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(INTL_LOCALE[locale], {
      minimumFractionDigits: minDigits,
      maximumFractionDigits: maxDigits,
      useGrouping: false,
    });
    numberFormats.set(key, fmt);
  }
  return fmt;
}

/** Numero con al massimo un decimale, separatore della lingua: 0,8 · 2 · 1,3. */
export function formatNumber(n: number, locale: Locale = LOCALE): string {
  return numberFormat(locale, 0, 1).format(n);
}

/**
 * Numero con un numero FISSO di decimali, separatore della lingua: 1,0 · 0,8.
 * Per le colonne di valori (altezze, millimetri) dove "1" e "1,0" non devono
 * cambiare larghezza da una riga all'altra.
 */
export function formatFixed(n: number, digits = 1, locale: Locale = LOCALE): string {
  return numberFormat(locale, digits, digits).format(n);
}

export type MessageParams = Record<string, string | number>;

/**
 * Frase della chiave con i segnaposto `{nome}` riempiti; i numeri passano da
 * `formatNumber`. Un segnaposto senza valore resta com'è (si vede subito nei test).
 */
export function t(key: MessageKey, params?: MessageParams, locale: Locale = LOCALE): string {
  const template = CATALOGS[locale][key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name];
    if (value === undefined) return whole;
    return typeof value === "number" ? formatNumber(value, locale) : value;
  });
}

/**
 * Come `t`, ma i segnaposto possono essere qualsiasi cosa (es. un `<strong>`
 * di React): restituisce i pezzi in ordine, da mettere direttamente nel JSX.
 * Serve per le frasi con una parte evidenziata, senza spezzarle in due chiavi
 * (in un'altra lingua la parte evidenziata può cadere in un altro punto).
 */
export function tParts<T>(key: MessageKey, params: Record<string, T>, locale: Locale = LOCALE): (string | T)[] {
  const template = CATALOGS[locale][key];
  const parts: (string | T)[] = [];
  let last = 0;
  for (const match of template.matchAll(/\{(\w+)\}/g)) {
    const value = params[match[1]];
    if (value === undefined) continue;
    if (match.index > last) parts.push(template.slice(last, match.index));
    parts.push(value);
    last = match.index + match[0].length;
  }
  if (last < template.length) parts.push(template.slice(last));
  return parts;
}
