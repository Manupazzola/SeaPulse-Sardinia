import { it, type MessageKey, type Messages } from "./it";

export type { MessageKey } from "./it";

/** Lingue disponibili. Oggi solo l'italiano; l'inglese arriva in Fase 9. */
export type Locale = "it";

const CATALOGS: Record<Locale, Messages> = { it };
const INTL_LOCALE: Record<Locale, string> = { it: "it-IT" };

/** Lingua attiva. Unica per ora: quando arriva la scelta della lingua si passa da qui. */
export const LOCALE: Locale = "it";

const numberFormats = new Map<Locale, Intl.NumberFormat>();

/** Numero con al massimo un decimale, separatore della lingua: 0,8 · 2 · 1,3. */
export function formatNumber(n: number, locale: Locale = LOCALE): string {
  let fmt = numberFormats.get(locale);
  if (!fmt) {
    fmt = new Intl.NumberFormat(INTL_LOCALE[locale], { maximumFractionDigits: 1, useGrouping: false });
    numberFormats.set(locale, fmt);
  }
  return fmt.format(n);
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
