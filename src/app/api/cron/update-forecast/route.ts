import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { createSupabaseForecastRepository } from "@/lib/cron/repository";
import { runForecastUpdate } from "@/lib/cron/updateForecast";
import { env } from "@/config/env";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Target del cron di aggiornamento (Vercel Cron, o un trigger esterno che
 * mandi lo stesso header). Protetta da CRON_SECRET: Vercel aggiunge
 * automaticamente `Authorization: Bearer <CRON_SECRET>` alle chiamate dei
 * propri cron job quando quella env var è impostata sul progetto.
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${env.cronSecret()}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const repo = createSupabaseForecastRepository(createServiceClient());

  try {
    const result = await runForecastUpdate(repo);

    if (result.gridCellsFailed.length > 0) {
      console.error("Celle Open-Meteo fallite in questo run:", result.gridCellsFailed);
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("Aggiornamento forecast fallito completamente", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
