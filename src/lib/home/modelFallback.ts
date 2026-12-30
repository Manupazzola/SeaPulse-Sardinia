import type { WeatherSource } from "@/lib/pipeline/openDataWeather";

/** Come lo scrive scripts/forecast/run.mts in "grids/status.json". */
export type ModelStatus = {
  t0: string;
  degraded: WeatherSource[];
  /** Corsa usata per fonte ("YYYYMMDDHH" UTC), null se la fonte è caduta. Assente nei file vecchi. */
  runs?: Record<string, string | null>;
  /** Quando la pipeline ha scritto lo stato (ISO UTC). Assente nei file vecchi. */
  generatedAt?: string;
};

const MODELS: Record<WeatherSource, { name: string; role: string }> = {
  icon2i: { name: "ICON-2I", role: "i dettagli delle prime 72 ore" },
  iconeu: { name: "ICON-EU", role: "le ore da 72 a 120" },
  ecmwf: { name: "ECMWF", role: "le ore oltre le 120" },
};

/** Ore da adesso che ogni modello copre, più o meno (le corse hanno già qualche ora). */
const HORIZON_HOURS: Record<WeatherSource, number> = { icon2i: 72, iconeu: 120, ecmwf: Infinity };

/** Modelli caduti nell'ultimo giro che a quest'ora ci sarebbero stati, e quanti ne restano. */
export function missingModels(
  degraded: readonly WeatherSource[] | undefined,
  hourOffset: number,
): { names: string[]; left: number } {
  const expected = (Object.keys(MODELS) as WeatherSource[]).filter((s) => hourOffset <= HORIZON_HOURS[s]);
  const missing = expected.filter((s) => degraded?.includes(s));
  return { names: missing.map((s) => MODELS[s].name), left: expected.length - missing.length };
}

/**
 * Avviso da mostrare quando una fonte meteo è caduta e ha preso il suo posto
 * un altro modello. Mai silenzioso: se non c'è ripiego il testo dice che
 * quelle ore sono "—". Riguarda vento e meteo, non il mare (Copernicus).
 * `null` = tutto regolare.
 */
export function modelFallbackNotice(degraded: readonly WeatherSource[] | undefined): string | null {
  if (!degraded || degraded.length === 0) return null;
  const down = degraded.filter((s) => s in MODELS);
  if (down.length === 0) return null;
  const names = down.map((s) => MODELS[s].name).join(" e ");
  const lost = down.map((s) => MODELS[s].role).join(" e ");
  const verb = down.length > 1 ? "non sono disponibili" : "non è disponibile";
  const remedy = down.includes("ecmwf") && down.length === 1
    ? "oltre le 120 ore vento e meteo mancano (—)"
    : down.length === 3
      ? "vento e meteo mancano (—)"
      : "vento e meteo vengono da modelli meno dettagliati e possono essere meno precisi";
  return `${names} ${verb}: per ${lost} ${remedy}.`;
}
