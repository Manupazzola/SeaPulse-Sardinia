import { NextResponse } from "next/server";
import { cachedGrid } from "./gridCache";

/**
 * Ogni griglia si rilegge dallo storage della pipeline al massimo una volta
 * ogni 3 ore: la pipeline gira 2 volte al giorno e la griglia copre 8 giorni,
 * quindi l'ora corrente c'è sempre.
 */
export const GRID_TTL_MS = 3 * 60 * 60 * 1000;
/** Se la lettura fallisce si serve l'ultima buona fino a 12 ore. */
const GRID_MAX_STALE_MS = 12 * 60 * 60 * 1000;

/**
 * Risposta comune delle route /api/grid/*: griglia dalla cache del server, e
 * header perché anche la CDN di Vercel la tenga fino alla scadenza —
 * così la maggior parte delle aperture non arriva nemmeno alla funzione.
 * `s-maxage` è il tempo che manca alla scadenza, non un'ora fissa: una
 * griglia già vecchia di 2 ore non deve restare in CDN per altre 3.
 */
export async function gridResponse<T>(key: string, load: () => Promise<T>, ttlMs: number = GRID_TTL_MS) {
  try {
    // La griglia parte da mezzanotte UTC: a giorno nuovo va riscaricata anche
    // se ha meno di 3 ore, altrimenti "adesso + 7 giorni" uscirebbe dai dati.
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const { value, ageMs } = await cachedGrid(`${key}:${day}`, ttlMs, GRID_MAX_STALE_MS, load, undefined, key);
    const untilMidnightMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime();
    const remainingS = Math.max(60, Math.round(Math.min(ttlMs - ageMs, untilMidnightMs) / 1000));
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
