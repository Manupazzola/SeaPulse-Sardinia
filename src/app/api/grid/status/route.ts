import { gridResponse } from "@/lib/grid/gridRoute";
import { pipelineGrid } from "@/lib/grid/pipelineGrid";
import type { ModelStatus } from "@/lib/home/modelFallback";

export const dynamic = "force-dynamic";

/** Cache breve: l'avviso "dati non aggiornati" deve sparire poco dopo un giro riuscito. */
const STATUS_TTL_MS = 10 * 60 * 1000;

/**
 * Stato dei modelli meteo dell'ultimo giro della pipeline (quali fonti sono
 * cadute e hanno lasciato il posto a un ripiego, corse usate, ora del giro).
 * Nessun limite di età, a differenza delle altre griglie: se la pipeline si
 * ferma, lo stato vecchio è proprio ciò che serve per dirlo all'utente.
 */
export async function GET() {
  return gridResponse("status", async () => {
    const status = await pipelineGrid<ModelStatus>("status.json", Infinity);
    if (!status) throw new Error("Stato dei modelli assente");
    return status;
  }, STATUS_TTL_MS);
}
