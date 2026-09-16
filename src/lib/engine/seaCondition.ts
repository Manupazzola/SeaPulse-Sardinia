import type { SeaCondition } from "@/lib/supabase/enums";

const WAVE_SPEED_CONSTANT = 3.03;
const GLASSY_WIND_THRESHOLD_KT = 3;

/** Velocità di gruppo dell'onda (nodi), approssimata da periodo e costante 3,03. */
export function waveSpeedKt(periodS: number): number {
  return WAVE_SPEED_CONSTANT * periodS;
}

/**
 * Box "Condizione mare": comunica quanto è pulita l'onda, non la sicurezza.
 * Il vetroso (vento < 3kt) vince su qualsiasi rapporto.
 */
export function seaCondition(windSpeedKt: number, periodS: number): SeaCondition {
  if (windSpeedKt < GLASSY_WIND_THRESHOLD_KT) {
    return "vetroso";
  }

  const ratio = windSpeedKt / waveSpeedKt(periodS);

  if (ratio < 0.4) return "organizzato";
  if (ratio < 0.7) return "parzialmente_organizzato";
  if (ratio <= 1.0) return "mosso";
  return "disordinato";
}
