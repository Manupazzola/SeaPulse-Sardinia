import { gridResponse } from "@/lib/grid/gridRoute";
import { pipelineGrid } from "@/lib/grid/pipelineGrid";
import type { ModelStatus } from "@/lib/home/modelFallback";

export const dynamic = "force-dynamic";

/**
 * Stato dei modelli meteo dell'ultimo giro della pipeline (quali fonti sono
 * cadute e hanno lasciato il posto a un ripiego). Stessa cache e stesso limite
 * di età delle altre griglie: vedi gridRoute.ts.
 */
export async function GET() {
  return gridResponse("status", async () => {
    const status = await pipelineGrid<ModelStatus>("status.json");
    if (!status) throw new Error("Stato dei modelli assente o fermo da oltre 36 ore");
    return status;
  });
}
