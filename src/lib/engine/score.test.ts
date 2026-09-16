import { describe, expect, it } from "vitest";
import { aggregateRisk } from "./score";
import type { VariableColor, VariableWeight } from "@/types/engine";

// Pesi SURF dal brief: Vento 35% · Onda 30% · Qualità onda 20% · Periodo 15%
const surfWeights: VariableWeight[] = [
  { variableCode: "vento", weight: 0.35 },
  { variableCode: "onda", weight: 0.3 },
  { variableCode: "qualita_onda", weight: 0.2 },
  { variableCode: "periodo", weight: 0.15 },
];

describe("aggregateRisk", () => {
  it("tutto verde → punteggio 0, colore verde, nessun veto", () => {
    const colors: VariableColor[] = [
      { variableCode: "vento", color: "verde", isVeto: false },
      { variableCode: "onda", color: "verde", isVeto: false },
      { variableCode: "qualita_onda", color: "verde", isVeto: false },
      { variableCode: "periodo", color: "verde", isVeto: false },
    ];
    expect(aggregateRisk(colors, surfWeights)).toEqual({
      color: "verde",
      score: 0,
      vetoTriggered: false,
      vetoReason: null,
    });
  });

  it("somma pesata arrotondata al colore più vicino, senza veto", () => {
    const colors: VariableColor[] = [
      { variableCode: "vento", color: "rosso", isVeto: false },
      { variableCode: "onda", color: "rosso", isVeto: false }, // es. piatto, non veto
      { variableCode: "qualita_onda", color: "giallo", isVeto: false },
      { variableCode: "periodo", color: "giallo", isVeto: false },
    ];
    // score = 2*0.35 + 2*0.30 + 1*0.20 + 1*0.15 = 1.65 → round → 2 → rosso
    const result = aggregateRisk(colors, surfWeights);
    expect(result.score).toBeCloseTo(1.65, 10);
    expect(result.color).toBe("rosso");
    expect(result.vetoTriggered).toBe(false);
  });

  it("il veto forza rosso a prescindere dal punteggio", () => {
    const colors: VariableColor[] = [
      { variableCode: "vento", color: "verde", isVeto: false },
      { variableCode: "onda", color: "rosso", isVeto: true }, // onda pericolosa
      { variableCode: "qualita_onda", color: "verde", isVeto: false },
      { variableCode: "periodo", color: "verde", isVeto: false },
    ];
    const result = aggregateRisk(colors, surfWeights);
    expect(result.color).toBe("rosso");
    expect(result.vetoTriggered).toBe(true);
    expect(result.vetoReason).toBe("onda");
    expect(result.score).toBeCloseTo(0.6, 10); // punteggio grezzo, non sovrascritto dal veto
  });
});
