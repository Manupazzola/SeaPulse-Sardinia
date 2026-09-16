import { classifyWind } from "./wind";
import { effectiveSwellHeight } from "./shielding";
import { kmhToKnots } from "./units";
import { evaluateThreshold } from "./thresholds";
import { aggregateRisk } from "./score";
import type { RiskAggregation, ThresholdBand, VariableColor, VariableWeight } from "@/types/engine";

export type KayakZoneConfig = {
  bearingDeg: number;
  hasAsinaraShielding: boolean;
};

export type KayakHourlyInput = {
  windSpeedKt: number;
  windDirectionDeg: number;
  /** Altezza onda combinata (Open-Meteo `wave_height`, swell+wind wave), non solo swell. */
  waveHeightM: number;
  waveDirectionDeg: number;
  oceanCurrentVelocityKmh: number;
};

/** Bande soglia già filtrate per sport ('kayak' o 'sup') e il livello richiesto. */
export type KayakThresholdSet = {
  vento: ThresholdBand[];
  corrente: ThresholdBand[];
  onda: ThresholdBand[];
};

/**
 * Calcola il rischio kayak/SUP per una zona in una singola ora.
 *
 * Il veto sul vento (bande `is_veto=true` in `thresholds`) vale SOLO quando il
 * vento è classificato offshore (assunzione documentata in supabase/seed.sql):
 * un vento rosso onshore/cross-shore non forza il rosso finale da solo, un
 * offshore rosso sì (rischio di essere portati al largo). Il veto sulla
 * corrente resta invece assoluto (nessuna condizione), come da soglie.
 *
 * La schermatura Asinara, dove applicabile (sotto-zona Porto Torres), riusa la
 * stessa funzione degli spot surf sull'onda combinata — non un meccanismo nuovo.
 */
export function computeKayakHour(
  config: KayakZoneConfig,
  input: KayakHourlyInput,
  thresholds: KayakThresholdSet,
  weights: VariableWeight[],
): RiskAggregation {
  const { classification } = classifyWind(input.windDirectionDeg, config.bearingDeg);
  const ventoEval = evaluateThreshold(input.windSpeedKt, thresholds.vento);
  const ventoIsVeto = ventoEval.isVeto && classification === "offshore";

  const effectiveWaveHeightM = effectiveSwellHeight(
    input.waveHeightM,
    input.waveDirectionDeg,
    config.hasAsinaraShielding,
  );
  const ondaEval = evaluateThreshold(effectiveWaveHeightM, thresholds.onda);

  const currentKt = kmhToKnots(input.oceanCurrentVelocityKmh);
  const correnteEval = evaluateThreshold(currentKt, thresholds.corrente);

  const variableColors: VariableColor[] = [
    { variableCode: "vento", color: ventoEval.color, isVeto: ventoIsVeto },
    { variableCode: "corrente", color: correnteEval.color, isVeto: correnteEval.isVeto },
    { variableCode: "onda", color: ondaEval.color, isVeto: ondaEval.isVeto },
  ];

  return aggregateRisk(variableColors, weights);
}
