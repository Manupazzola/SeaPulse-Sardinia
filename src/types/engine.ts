import type { RiskColor } from "@/lib/supabase/enums";

export type WindClassification = "onshore" | "cross-shore" | "offshore";

/** Una riga della tabella `thresholds`: una banda colore per una variabile. */
export type ThresholdBand = {
  color: RiskColor;
  minValue: number | null;
  minInclusive: boolean;
  maxValue: number | null;
  maxInclusive: boolean;
  isVeto: boolean;
};

export type ThresholdEvaluation = {
  color: RiskColor;
  isVeto: boolean;
};

/** Peso di una variabile nel punteggio pesato di uno sport (righe di `risk_weights`). */
export type VariableWeight = {
  variableCode: string;
  weight: number;
};

export type VariableColor = {
  variableCode: string;
  color: RiskColor;
  isVeto: boolean;
};

export type RiskAggregation = {
  color: RiskColor;
  score: number;
  vetoTriggered: boolean;
  /**
   * Con veto: la variabile che l'ha fatto scattare (es. "onda"). Senza veto,
   * per il rosso "non c'è niente da surfare" del surf: `NOTHING_TO_SURF` in computeSurfRisk.ts
   * (mare piatto o periodo corto), così la scheda non lo tratta da pericolo.
   */
  vetoReason: string | null;
};
