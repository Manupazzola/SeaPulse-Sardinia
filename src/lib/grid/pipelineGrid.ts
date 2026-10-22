import { env } from "@/config/env";

/** Oltre quest'età una griglia della pipeline è considerata ferma (la pipeline gira 2 volte al giorno). */
const PIPELINE_MAX_AGE_MS = 36 * 60 * 60 * 1000;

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
    const age = Date.now() - Date.parse(`${wire.t0}:00:00Z`);
    return age >= 0 && age < maxAgeMs ? wire : null;
  } catch {
    return null;
  }
}
