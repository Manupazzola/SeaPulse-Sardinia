import { fetchOpenMeteo, gridResponse } from "@/lib/grid/gridRoute";
import { pipelineGrid } from "@/lib/grid/pipelineGrid";
import { parseWaveGrid, waveGridToWire, waveGridUrl, type WaveGridWire } from "@/lib/home/waveLayer";

export const dynamic = "force-dynamic";

/**
 * Griglia onde della mappa, con cache: vedi gridRoute.ts.
 * Fonte: pipeline (Copernicus Marine); Open-Meteo Marine solo di riserva
 * finché la pipeline non è in produzione.
 */
export async function GET() {
  return gridResponse("waves", async () => {
    const fromPipeline = await pipelineGrid<WaveGridWire>("waves.json");
    if (fromPipeline) return fromPipeline;
    return waveGridToWire(
      parseWaveGrid((await fetchOpenMeteo(waveGridUrl(), "Open-Meteo Marine")) as Parameters<typeof parseWaveGrid>[0]),
    );
  });
}
