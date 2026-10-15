import { gridResponse } from "@/lib/grid/gridRoute";
import { pipelineGrid } from "@/lib/grid/pipelineGrid";
import type { WeatherGridWire } from "@/lib/home/weatherGrid";

export const dynamic = "force-dynamic";

/**
 * Griglia meteo (nuvole, pioggia, vento) per i livelli a macchie, con cache: vedi gridRoute.ts.
 * Fonte: pipeline a dati aperti. Se la griglia manca o è ferma da oltre 36 ore
 * risponde 502: mai un dato vecchio spacciato per attuale.
 */
export async function GET() {
  return gridResponse("weather", async () => {
    const fromPipeline = await pipelineGrid<WeatherGridWire>("weather.json");
    if (!fromPipeline) throw new Error("Griglia meteo della pipeline assente o ferma da oltre 36 ore");
    return fromPipeline;
  });
}
