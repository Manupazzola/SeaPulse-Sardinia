import { fetchOpenMeteo, gridResponse } from "@/lib/grid/gridRoute";
import { parseWeatherGrid, weatherGridToWire, weatherGridUrl } from "@/lib/home/weatherGrid";

export const dynamic = "force-dynamic";

/** Griglia meteo (nuvole, pioggia, vento) per i livelli a macchie, con cache: vedi gridRoute.ts. */
export async function GET() {
  return gridResponse("weather", async () =>
    weatherGridToWire(
      parseWeatherGrid(
        (await fetchOpenMeteo(weatherGridUrl(), "Open-Meteo")) as Parameters<typeof parseWeatherGrid>[0],
      ),
    ),
  );
}
