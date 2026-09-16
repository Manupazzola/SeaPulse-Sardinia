import type { RiskColor } from "@/lib/supabase/enums";
import type { RiskAggregation, VariableColor, VariableWeight } from "@/types/engine";

const COLOR_VALUE: Record<RiskColor, number> = { verde: 0, giallo: 1, rosso: 2 };

/**
 * Punteggio pesato → colore finale. Il brief definisce somma pesata e veto ma
 * non la mappa punteggio→colore: qui si arrotonda al colore intero più vicino
 * (0=verde, 1=giallo, 2=rosso), la lettura più naturale di "media pesata di
 * valori 0/1/2". Da confermare con l'istruttore prima di fidarsene in produzione.
 */
export function aggregateRisk(
  variableColors: VariableColor[],
  weights: VariableWeight[],
): RiskAggregation {
  const veto = variableColors.find((v) => v.isVeto && v.color === "rosso");

  const score = variableColors.reduce((sum, v) => {
    const weight = weights.find((w) => w.variableCode === v.variableCode)?.weight ?? 0;
    return sum + weight * COLOR_VALUE[v.color];
  }, 0);

  if (veto) {
    return {
      color: "rosso",
      score,
      vetoTriggered: true,
      vetoReason: veto.variableCode,
    };
  }

  const rounded = Math.min(2, Math.max(0, Math.round(score)));
  const color = (Object.keys(COLOR_VALUE) as RiskColor[]).find(
    (c) => COLOR_VALUE[c] === rounded,
  ) as RiskColor;

  return { color, score, vetoTriggered: false, vetoReason: null };
}
