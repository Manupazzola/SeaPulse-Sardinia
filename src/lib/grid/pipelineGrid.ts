import { env } from "@/config/env";

/** Oltre quest'età una griglia della pipeline è considerata ferma (la pipeline gira 2 volte al giorno). */
const PIPELINE_MAX_AGE_MS = 36 * 60 * 60 * 1000;

/**
 * Limite per le onde: il loro `t0` è la mezzanotte UTC del giorno del giro
 * (pipeline/marine.py), non l'ora del giro. Un giro fatto nel giorno D resta
 * valido fino alle 00 del giorno D+2, cioè tra 24 e 48 h dopo il giro.
 * Con 36 h la griglia risultava ferma ogni giorno dalle 12 UTC fino al giro
 * del mattino, che GitHub fa partire con circa 7 h di ritardo.
 */
export const WAVES_MAX_AGE_MS = 48 * 60 * 60 * 1000;

/** La griglia con questo `t0` ("YYYY-MM-DDTHH", UTC) è abbastanza recente? */
export function isPipelineGridFresh(t0: string, nowMs: number, maxAgeMs: number = PIPELINE_MAX_AGE_MS): boolean {
  const age = nowMs - Date.parse(`${t0}:00:00Z`);
  return age >= 0 && age < maxAgeMs;
}

/**
 * Con `maxAgeMs` si cambia il limite di età (es. `Infinity` per lo stato, che
 * deve restare leggibile proprio quando la pipeline è ferma).
 *
 * Griglia prodotta dalla pipeline a dati aperti (scripts/forecast/run.mts →
 * storage "grids"), se c'è ed è recente; altrimenti null.
 */
export async function pipelineGrid<T extends { t0: string }>(
  name: "weather.json" | "waves.json" | "status.json",
  maxAgeMs: number = PIPELINE_MAX_AGE_MS,
): Promise<T | null> {
  try {
    const res = await fetch(`${env.supabaseUrl()}/storage/v1/object/public/grids/${name}`, { cache: "no-store" });
    if (!res.ok) return null;
    const wire = (await res.json()) as T;
    return isPipelineGridFresh(wire.t0, Date.now(), maxAgeMs) ? wire : null;
  } catch {
    return null;
  }
}
