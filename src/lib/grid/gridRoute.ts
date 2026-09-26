import { NextResponse } from "next/server";
import { cachedGrid } from "./gridCache";

/** Ogni griglia si scarica da Open-Meteo al massimo una volta l'ora. */
export const GRID_TTL_MS = 60 * 60 * 1000;
/** Se Open-Meteo non risponde si serve l'ultima buona fino a 6 ore. */
const GRID_MAX_STALE_MS = 6 * 60 * 60 * 1000;

/**
 * Risposta comune delle route /api/grid/*: griglia dalla cache del server, e
 * header perché anche la CDN di Vercel la tenga per il resto dell'ora —
 * così la maggior parte delle aperture non arriva nemmeno alla funzione.
 * `s-maxage` è il tempo che manca alla scadenza, non un'ora fissa: una
 * griglia già vecchia di 50 minuti non deve restare in CDN per un'altra ora.
 */
export async function gridResponse<T>(key: string, load: () => Promise<T>) {
  try {
    const { value, ageMs } = await cachedGrid(key, GRID_TTL_MS, GRID_MAX_STALE_MS, load);
    const remainingS = Math.max(60, Math.round((GRID_TTL_MS - ageMs) / 1000));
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
