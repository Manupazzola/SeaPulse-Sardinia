import { gridResponse } from "@/lib/grid/gridRoute";
import { pipelineGrid, WAVES_MAX_AGE_MS } from "@/lib/grid/pipelineGrid";
import type { WaveGridWire } from "@/lib/home/waveLayer";

export const dynamic = "force-dynamic";

/**
 * Griglia onde della mappa, con cache: vedi gridRoute.ts.
 * Fonte: pipeline (Copernicus Marine). Se la griglia manca o il suo t0
 * (mezzanotte UTC del giorno del giro) ha più di 48 ore risponde 502:
 * mai un dato vecchio spacciato per attuale. Vedi WAVES_MAX_AGE_MS.
 */
export async function GET() {
  return gridResponse("waves", async () => {
    const fromPipeline = await pipelineGrid<WaveGridWire>("waves.json", WAVES_MAX_AGE_MS);
    if (!fromPipeline) throw new Error("Griglia onde della pipeline assente o ferma da oltre 48 ore");
    return fromPipeline;
  });
}
