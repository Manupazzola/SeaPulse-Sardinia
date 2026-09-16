import { describe, expect, it } from "vitest";
import { evaluateThreshold, evaluateThresholdWithTolerance } from "./thresholds";
import type { ThresholdBand } from "@/types/engine";

// Onda PRINCIPIANTE dal brief: doppia coda sicurezza+surfabilità.
// Il veto vive solo sulla banda "pericolosa", non su quella "piatta".
const ondaPrincipiante: ThresholdBand[] = [
  { color: "rosso", minValue: null, maxValue: 0.4, minInclusive: true, maxInclusive: false, isVeto: false },
  { color: "verde", minValue: 0.4, maxValue: 0.8, minInclusive: true, maxInclusive: false, isVeto: false },
  { color: "giallo", minValue: 0.8, maxValue: 1, minInclusive: true, maxInclusive: false, isVeto: false },
  { color: "rosso", minValue: 1, maxValue: null, minInclusive: true, maxInclusive: true, isVeto: true },
];

describe("evaluateThreshold", () => {
  it("colora piatto come rosso ma senza veto", () => {
    expect(evaluateThreshold(0.2, ondaPrincipiante)).toEqual({ color: "rosso", isVeto: false });
  });

  it("colora verde/giallo nelle bande centrali", () => {
    expect(evaluateThreshold(0.5, ondaPrincipiante)).toEqual({ color: "verde", isVeto: false });
    expect(evaluateThreshold(0.9, ondaPrincipiante)).toEqual({ color: "giallo", isVeto: false });
  });

  it("colora pericoloso come rosso CON veto", () => {
    expect(evaluateThreshold(1.2, ondaPrincipiante)).toEqual({ color: "rosso", isVeto: true });
  });

  it("include i bordi delle bande", () => {
    expect(evaluateThreshold(0.4, ondaPrincipiante)).toEqual({ color: "verde", isVeto: false });
    expect(evaluateThreshold(1, ondaPrincipiante)).toEqual({ color: "rosso", isVeto: true });
  });

  it("lancia un errore se nessuna banda copre il valore (buco nei dati)", () => {
    const bandeIncomplete: ThresholdBand[] = [
      { color: "verde", minValue: 0, maxValue: 5, minInclusive: true, maxInclusive: true, isVeto: false },
    ];
    expect(() => evaluateThreshold(10, bandeIncomplete)).toThrow();
  });
});

describe("evaluateThresholdWithTolerance", () => {
  it("un valore di poco oltre la soglia resta nella banda migliore con 5% di tolleranza", () => {
    // 0,82 è "giallo" secco (0,80-1m), ma è entro il 5% di tolleranza su 0,80 → resta verde
    expect(evaluateThresholdWithTolerance(0.82, ondaPrincipiante, 0.05)).toEqual({
      color: "verde",
      isVeto: false,
    });
  });

  it("un valore ben oltre la soglia, fuori tolleranza, cambia comunque colore", () => {
    expect(evaluateThresholdWithTolerance(0.95, ondaPrincipiante, 0.05)).toEqual({
      color: "giallo",
      isVeto: false,
    });
  });

  it("senza tolleranza (0) si comporta come evaluateThreshold", () => {
    expect(evaluateThresholdWithTolerance(0.9, ondaPrincipiante, 0)).toEqual(
      evaluateThreshold(0.9, ondaPrincipiante),
    );
  });
});
