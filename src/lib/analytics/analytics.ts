import { APP_TIME_ZONE, hourOffsetToDate } from "@/lib/home/hourOffset";

// Eventi essenziali verso Umami Cloud (conteggi anonimi, niente cookie).
// Mai dati personali: niente email, id utente né coordinate GPS. Ogni
// proprietà allegata a un evento conta come un evento in più nel piano
// gratuito (100K al mese): teniamo al minimo.

type EventData = Record<string, string | number | boolean>;

declare global {
  interface Window {
    umami?: { track: (name: string, data?: EventData) => void };
  }
}

const dayKeyInZone = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: APP_TIME_ZONE,
});

/** Invia un evento. Non fa nulla se lo script non c'è (locale, anteprime, ad-blocker). */
export function trackEvent(name: string, data?: EventData): void {
  try {
    window.umami?.track(name, data);
  } catch {
    // l'analytics non deve mai rompere l'app
  }
}

/** Giorni di calendario (ora italiana) tra adesso e `offset` ore da adesso: 0 = oggi, 1 = domani… */
export function dayIndexFromNow(offset: number, now: Date = new Date()): number {
  const day = (d: Date) => Date.parse(`${dayKeyInZone.format(d)}T00:00:00Z`);
  return Math.round((day(hourOffsetToDate(offset, now)) - day(now)) / 86_400_000);
}
