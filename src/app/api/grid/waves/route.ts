import { gridResponse } from "@/lib/grid/gridRoute";
import { pipelineGrid } from "@/lib/grid/pipelineGrid";
import type { WaveGridWire } from "@/lib/home/waveLayer";

export const dynamic = "force-dynamic";

/**
 * Griglia onde della mappa, con cache: vedi gridRoute.ts.
 * Fonte: pipeline (Copernicus Marine). Se la griglia manca o è ferma da oltre
 * 36 ore risponde 502: mai un dato vecchio spacciato per attuale.
 */
export async function GET() {
  return gridResponse("waves", async () => {
    const fromPipeline = await pipelineGrid<WaveGridWire>("waves.json");
    if (!fromPipeline) throw new Error("Griglia onde della pipeline assente o ferma da oltre 36 ore");
    return fromPipeline;
  });
}
