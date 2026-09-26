import { fetchOpenMeteo, gridResponse } from "@/lib/grid/gridRoute";
import { parseWaveGrid, waveGridToWire, waveGridUrl } from "@/lib/home/waveLayer";

export const dynamic = "force-dynamic";

/** Griglia onde (Marine API) già con i buchi riempiti, con cache: vedi gridRoute.ts. */
export async function GET() {
  return gridResponse("waves", async () =>
    waveGridToWire(
      parseWaveGrid((await fetchOpenMeteo(waveGridUrl(), "Open-Meteo Marine")) as Parameters<typeof parseWaveGrid>[0]),
    ),
  );
}
