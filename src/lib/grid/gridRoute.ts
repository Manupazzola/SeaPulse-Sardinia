import { NextResponse } from "next/server";
import { cachedGrid } from "./gridCache";

/**
 * Ogni griglia si scarica da Open-Meteo al massimo una volta ogni 3 ore
 * (scelto con l'utente, 2026-09-27): Open-Meteo conta ogni punto (168) come
 * una richiesta, quindi ogni ora erano ~8.000 unità/giorno su 10.000 del
 * piano gratuito; ogni 3 ore ~2.700. I modelli meteo si aggiornano comunque
 * ogni poche ore, e la griglia copre 4 giorni: l'ora corrente c'è sempre.
 */
export const GRID_TTL_MS = 3 * 60 * 60 * 1000;
/** Se Open-Meteo non risponde si serve l'ultima buona fino a 12 ore. */
const GRID_MAX_STALE_MS = 12 * 60 * 60 * 1000;

/**
 * Risposta comune delle route /api/grid/*: griglia dalla cache del server, e
 * header perché anche la CDN di Vercel la tenga fino alla scadenza —
 * così la maggior parte delle aperture non arriva nemmeno alla funzione.
 * `s-maxage` è il tempo che manca alla scadenza, non un'ora fissa: una
 * griglia già vecchia di 2 ore non deve restare in CDN per altre 3.
 */
export async function gridResponse<T>(key: string, load: () => Promise<T>) {
  try {
    // La griglia parte da mezzanotte UTC: a giorno nuovo va riscaricata anche
    // se ha meno di 3 ore, altrimenti "adesso + 7 giorni" uscirebbe dai dati.
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const { value, ageMs } = await cachedGrid(`${key}:${day}`, GRID_TTL_MS, GRID_MAX_STALE_MS, load, undefined, key);
    const untilMidnightMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime();
    const remainingS = Math.max(60, Math.round(Math.min(GRID_TTL_MS - ageMs, untilMidnightMs) / 1000));
    return NextResponse.json(value, {
      headers: {
        "Cache-Control": `public, max-age=${Math.min(remainingS, 600)}, s-maxage=${remainingS}, stale-while-revalidate=600`,
      },
    });
  } catch (e) {
    console.error(`Griglia ${key} non disponibile`, e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}

/** Scarica da Open-Meteo, trasformando un errore HTTP in un messaggio leggibile. */
export async function fetchOpenMeteo(url: string, label: string): Promise<unknown> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`${label} ${res.status}`);
  return res.json();
}
