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

const periodo: ThresholdBand[] = [
  { color: "rosso", minValue: null, maxValue: 5, minInclusive: true, maxInclusive: false, isVeto: false },
  { color: "giallo", minValue: 5, maxValue: 8, minInclusive: true, maxInclusive: false, isVeto: false },
  { color: "verde", minValue: 8, maxValue: null, minInclusive: true, maxInclusive: true, isVeto: false },
];

const ventoOnshore: ThresholdBand[] = [
  { color: "verde", minValue: null, maxValue: 10, minInclusive: true, maxInclusive: false, isVeto: false },
  { color: "giallo", minValue: 10, maxValue: 22, minInclusive: true, maxInclusive: false, isVeto: false },
  { color: "rosso", minValue: 22, maxValue: null, minInclusive: true, maxInclusive: true, isVeto: false },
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

  it("il rosso resta rosso anche a un soffio dalla soglia (veto compreso)", () => {
    // 1,03 m: prima la banda veto si spostava a 1,05 e l'ora diventava gialla
    expect(evaluateThresholdWithTolerance(1.03, ondaPrincipiante, 0.05)).toEqual({ color: "rosso", isVeto: true });
    // piatto appena sotto 0,40: niente tolleranza verso il verde
    expect(evaluateThresholdWithTolerance(0.39, ondaPrincipiante, 0.05)).toEqual({ color: "rosso", isVeto: false });
  });

  it("verso il basso la tolleranza aiuta (periodo un po' sotto 8 s resta verde)", () => {
    // prima i confini salivano tutti: 7,7 s restava giallo e 5,1 s diventava rosso
    expect(evaluateThresholdWithTolerance(7.7, periodo, 0.05).color).toBe("verde");
    expect(evaluateThresholdWithTolerance(7.5, periodo, 0.05).color).toBe("giallo");
    expect(evaluateThresholdWithTolerance(5.1, periodo, 0.05).color).toBe("giallo");
  });

  it("il verde non peggiora mai: 0,41 m resta verde", () => {
    expect(evaluateThresholdWithTolerance(0.41, ondaPrincipiante, 0.05).color).toBe("verde");
  });

  it("vento: un giallo a 10,4 kt onshore torna verde, il rosso da 22 kt no", () => {
    expect(evaluateThresholdWithTolerance(10.4, ventoOnshore, 0.05).color).toBe("verde");
    expect(evaluateThresholdWithTolerance(10.6, ventoOnshore, 0.05).color).toBe("giallo");
    expect(evaluateThresholdWithTolerance(22.5, ventoOnshore, 0.05).color).toBe("rosso");
  });

  it("senza tolleranza (0) si comporta come evaluateThreshold", () => {
    expect(evaluateThresholdWithTolerance(0.9, ondaPrincipiante, 0)).toEqual(
      evaluateThreshold(0.9, ondaPrincipiante),
    );
  });
});
