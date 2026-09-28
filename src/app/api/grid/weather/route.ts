import { fetchOpenMeteo, gridResponse } from "@/lib/grid/gridRoute";
import { pipelineGrid } from "@/lib/grid/pipelineGrid";
import { parseWeatherGrid, weatherGridToWire, weatherGridUrl, type WeatherGridWire } from "@/lib/home/weatherGrid";

export const dynamic = "force-dynamic";

/**
 * Griglia meteo (nuvole, pioggia, vento) per i livelli a macchie, con cache: vedi gridRoute.ts.
 * Fonte: pipeline a dati aperti; Open-Meteo solo di riserva finché la pipeline
 * non è in produzione (poi va tolto: il piano gratuito non è per uso commerciale).
 */
export async function GET() {
  return gridResponse("weather", async () => {
    const fromPipeline = await pipelineGrid<WeatherGridWire>("weather.json");
    if (fromPipeline) return fromPipeline;
    return weatherGridToWire(
      parseWeatherGrid(
        (await fetchOpenMeteo(weatherGridUrl(), "Open-Meteo")) as Parameters<typeof parseWeatherGrid>[0],
      ),
    );
  });
}
