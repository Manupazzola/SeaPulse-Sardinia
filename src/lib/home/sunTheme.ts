/**
 * Design S4 — tema automatico col sole (09/11/2026, scelta dell'autore).
 *
 * Chi controlla il mare all'alba o dopo il tramonto ha gli occhi abituati al
 * buio: un'app chiara abbaglia. Quindi il tema non segue più il telefono ma il
 * sole della Sardegna: SCURO da `SUN_THEME_MARGIN_MIN` minuti prima del
 * tramonto a `SUN_THEME_MARGIN_MIN` minuti dopo l'alba, CHIARO nel resto del
 * giorno (al sole il chiaro si legge meglio, vedi design S3).
 *
 * Il bottone sole/luna forza il tema opposto solo FINO AL PROSSIMO CAMBIO del
 * sole: in quel momento l'automatico arriva da solo allo stesso tema, quindi
 * la scadenza non si vede. Ripremerlo mentre è forzato torna all'automatico.
 *
 * Tutto gira nello script in <head> (`SUN_THEME_SCRIPT`), prima che la pagina
 * si disegni: niente lampo del tema sbagliato e niente React, così vale su
 * ogni pagina (home, "Come calcoliamo", diario).
 */

/** Centro della Sardegna: tra nord e sud l'alba cambia di pochi minuti. */
export const SUN_THEME_POINT = { lat: 40.1, lon: 9.0 } as const;
/** Scelta di design, non di sicurezza: il chiaro arriva quando il sole è già un po' su. */
export const SUN_THEME_MARGIN_MIN = 30;

/** Scelta manuale: `{"theme":"dark","until":<ms UTC>}`. I vecchi valori "light"/"dark" fissi non valgono più. */
export const THEME_STORAGE_KEY = "seapulse:theme";
/** Evento che il bottone lancia dopo aver cambiato la scelta: lo script riapplica il tema. */
export const THEME_CHANGE_EVENT = "seapulse:theme";

/** Colori della barra di stato del telefono, uguali a `--sp-surface` dei due temi. */
const THEME_COLOR = { light: "#f2f6f8", dark: "#08161c" } as const;

export type ResolvedTheme = "light" | "dark";
export type SunThemeState = { theme: ResolvedTheme; untilMs: number };
export type ThemeOverride = { theme: ResolvedTheme; until: number };

/**
 * Tema del sole all'istante `nowMs` e fino a quando vale.
 *
 * DEVE restare AUTOSUFFICIENTE (niente import, niente costanti esterne, niente
 * altre funzioni del modulo): viene copiata come testo nello script di <head>.
 * Il calcolo è lo stesso NOAA di `src/lib/engine/sunTimes.ts`; il test
 * `sunTheme.test.ts` verifica che i due restino d'accordo tutto l'anno.
 */
export function sunThemeAt(nowMs: number, lat: number, lon: number, marginMin: number): SunThemeState {
  const R = Math.PI / 180;
  const DAY = 86_400_000;
  const sun = (midnight: number): [number, number] => {
    const t = (midnight / DAY + 2440588 - 2451545) / 36525;
    const l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
    const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
    const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
    const c =
      Math.sin(m * R) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
      Math.sin(2 * m * R) * (0.019993 - 0.000101 * t) +
      Math.sin(3 * m * R) * 0.000289;
    const om = 125.04 - 1934.136 * t;
    const lambda = l0 + c - 0.00569 - 0.00478 * Math.sin(om * R);
    const eps =
      23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om * R);
    const decl = Math.asin(Math.sin(eps * R) * Math.sin(lambda * R));
    const y = Math.tan((eps / 2) * R) ** 2;
    const eq =
      (4 / R) *
      (y * Math.sin(2 * l0 * R) -
        2 * e * Math.sin(m * R) +
        4 * e * y * Math.sin(m * R) * Math.cos(2 * l0 * R) -
        0.5 * y * y * Math.sin(4 * l0 * R) -
        1.25 * e * e * Math.sin(2 * m * R));
    const cosH = (Math.cos(90.833 * R) - Math.sin(lat * R) * Math.sin(decl)) / (Math.cos(lat * R) * Math.cos(decl));
    const h = Math.acos(Math.min(1, Math.max(-1, cosH))) / R;
    const noon = 720 - 4 * lon - eq;
    return [midnight + (noon - 4 * h) * 60_000, midnight + (noon + 4 * h) * 60_000];
  };
  const margin = marginMin * 60_000;
  const midnight = Math.floor(nowMs / DAY) * DAY;
  const [rise, set] = sun(midnight);
  if (nowMs < rise + margin) return { theme: "dark", untilMs: rise + margin };
  if (nowMs < set - margin) return { theme: "light", untilMs: set - margin };
  return { theme: "dark", untilMs: sun(midnight + DAY)[0] + margin };
}

/** Il tema del sole adesso, con i valori fissi di SeaPulse. */
export function sunThemeNow(nowMs = Date.now()): SunThemeState {
  return sunThemeAt(nowMs, SUN_THEME_POINT.lat, SUN_THEME_POINT.lon, SUN_THEME_MARGIN_MIN);
}

/** Legge la scelta manuale salvata; `null` se manca, è scaduta o è nel vecchio formato. */
export function readOverride(raw: string | null, nowMs: number): ThemeOverride | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<ThemeOverride> | null;
    if (o && (o.theme === "light" || o.theme === "dark") && typeof o.until === "number" && o.until > nowMs) {
      return { theme: o.theme, until: o.until };
    }
  } catch {
    // vecchio formato ("light"/"dark" per sempre) o valore rovinato: vale l'automatico
  }
  return null;
}

/**
 * Cosa fa il bottone: se c'è una scelta manuale attiva la toglie (torna
 * l'automatico), altrimenti forza il tema opposto fino al prossimo cambio del
 * sole. Restituisce il nuovo valore da salvare (`null` = cancellare).
 */
export function nextOverride(raw: string | null, nowMs: number): ThemeOverride | null {
  if (readOverride(raw, nowMs)) return null;
  const sun = sunThemeNow(nowMs);
  return { theme: sun.theme === "dark" ? "light" : "dark", until: sun.untilMs };
}

/**
 * Script inline in <head>: applica il tema prima del primo disegno, lo
 * ricontrolla ogni minuto, quando il telefono torna in primo piano e quando il
 * bottone lancia `THEME_CHANGE_EVENT`. Aggiorna anche il colore della barra di
 * stato. Senza JavaScript resta il tema del telefono (CSS di globals.css).
 * La logica della scelta manuale è la stessa di `readOverride` (lo verifica il test).
 */
export const SUN_THEME_SCRIPT = `(function(){
var sunThemeAt=${sunThemeAt.toString()};
var K=${JSON.stringify(THEME_STORAGE_KEY)},C=${JSON.stringify(THEME_COLOR)};
function apply(){
var now=Date.now(),t=sunThemeAt(now,${SUN_THEME_POINT.lat},${SUN_THEME_POINT.lon},${SUN_THEME_MARGIN_MIN}).theme,o=null;
try{o=JSON.parse(localStorage.getItem(K)||"null");}catch(e){o=null;}
if(o&&(o.theme==="light"||o.theme==="dark")&&typeof o.until==="number"&&o.until>now)t=o.theme;
var r=document.documentElement;if(r.getAttribute("data-theme")!==t)r.setAttribute("data-theme",t);
var m=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<m.length;i++)m[i].setAttribute("content",C[t]);
}
apply();
setInterval(apply,60000);
document.addEventListener("visibilitychange",function(){if(!document.hidden)apply();});
document.addEventListener("DOMContentLoaded",apply);
window.addEventListener(${JSON.stringify(THEME_CHANGE_EVENT)},apply);
})();`;
