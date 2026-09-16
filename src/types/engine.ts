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
  vetoReason: string | null;
};
