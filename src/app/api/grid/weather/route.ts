import { fetchOpenMeteo, gridResponse } from "@/lib/grid/gridRoute";
import { parseWeatherGrid, weatherGridToWire, weatherGridUrl, type WeatherGridWire } from "@/lib/home/weatherGrid";
import { env } from "@/config/env";

export const dynamic = "force-dynamic";

/** Oltre quest'età la griglia della pipeline è considerata ferma (la pipeline gira 2 volte al giorno). */
const PIPELINE_MAX_AGE_MS = 36 * 60 * 60 * 1000;

/**
 * Griglia della pipeline a dati aperti (pipeline/weather.py → storage "grids"),
 * se c'è ed è recente. Prima ora = inizio della corsa del modello.
 */
async function pipelineGrid(): Promise<WeatherGridWire | null> {
  try {
    const res = await fetch(`${env.supabaseUrl()}/storage/v1/object/public/grids/weather.json`, { cache: "no-store" });
    if (!res.ok) return null;
    const wire = (await res.json()) as WeatherGridWire;
    const age = Date.now() - Date.parse(`${wire.t0}:00:00Z`);
    return age >= 0 && age < PIPELINE_MAX_AGE_MS ? wire : null;
  } catch {
    return null;
  }
}

/**
 * Griglia meteo (nuvole, pioggia, vento) per i livelli a macchie, con cache: vedi gridRoute.ts.
 * Fonte: pipeline a dati aperti; Open-Meteo solo di riserva finché la pipeline
 * non è in produzione (poi va tolto: il piano gratuito non è per uso commerciale).
 */
export async function GET() {
  return gridResponse("weather", async () => {
    const fromPipeline = await pipelineGrid();
    if (fromPipeline) return fromPipeline;
    return weatherGridToWire(
      parseWeatherGrid(
        (await fetchOpenMeteo(weatherGridUrl(), "Open-Meteo")) as Parameters<typeof parseWeatherGrid>[0],
      ),
    );
  });
}
