import type { SeaCondition } from "@/lib/supabase/enums";

const WAVE_SPEED_CONSTANT = 3.03;
export const GLASSY_WIND_THRESHOLD_KT = 3;

/** Rapporto vento / velocità dell'onda: sotto (organizzato, parz.) o fino a (mosso) questi valori. */
export const SEA_CONDITION_RATIOS = { organizzato: 0.4, parzialmente_organizzato: 0.7, mosso: 1.0 } as const;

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

  if (ratio < SEA_CONDITION_RATIOS.organizzato) return "organizzato";
  if (ratio < SEA_CONDITION_RATIOS.parzialmente_organizzato) return "parzialmente_organizzato";
  if (ratio <= SEA_CONDITION_RATIOS.mosso) return "mosso";
  return "disordinato";
}
