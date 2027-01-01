import { describe, expect, it } from "vitest";
import { computeSurfHour, nothingToSurfReason, type SurfSpotConfig, type SurfThresholdSet } from "./computeSurfRisk";
import type { ThresholdBand, VariableWeight } from "@/types/engine";

const band = (
  color: ThresholdBand["color"],
  min: number | null,
  max: number | null,
  isVeto = false,
): ThresholdBand => ({
  color,
  minValue: min,
  minInclusive: true,
  maxValue: max,
  maxInclusive: false,
  isVeto,
});

// Soglie surf esatte da supabase/seed.sql (onda: livello principiante).
const thresholds: SurfThresholdSet = {
  ventoOnshore: [band("verde", null, 10), band("giallo", 10, 22), band("rosso", 22, null)],
  ventoCrossshore: [band("giallo", null, 7), band("verde", 7, 18), band("rosso", 18, null)],
  ventoOffshore: [band("verde", null, 5), band("giallo", 5, 10), band("rosso", 10, null)],
  onda: [
    band("rosso", null, 0.4),
    band("verde", 0.4, 0.8),
    band("giallo", 0.8, 1.0),
    band("rosso", 1.0, null, true),
  ],
  qualitaOnda: [band("verde", null, 0.4), band("giallo", 0.4, 0.8), band("rosso", 0.8, null)],
  periodo: [band("rosso", null, 5), band("giallo", 5, 8), band("verde", 8, null)],
};

const weights: VariableWeight[] = [
  { variableCode: "vento", weight: 0.35 },
  { variableCode: "onda", weight: 0.3 },
  { variableCode: "qualita_onda", weight: 0.2 },
  { variableCode: "periodo", weight: 0.15 },
];

// Platamona Beachbreak: bearing 020°, finestra N-NE 0-45°, sabbia, schermato (configurazione fino al 01/01/2027).
const platamona: SurfSpotConfig = {
  bearingDeg: 20,
  swellWindowMinDeg: 0,
  swellWindowMaxDeg: 45,
  swellWindowWraps: false,
  bottomType: "sabbia",
  hasAsinaraShielding: true,
};

describe("computeSurfHour", () => {
  it("giornata pulita e nella media: tutto verde", () => {
    const result = computeSurfHour(
      platamona,
      {
        windSpeedKt: 8,
        windDirectionDeg: 20, // stesso bearing → onshore, diff 0
        swellWaveHeightM: 1.0,
        swellWaveDirectionDeg: 20, // dentro finestra e banda NE (0-45) → fattore 0.75
        swellWavePeriodS: 10,
        windWaveHeightM: 0.2,
      },
      thresholds,
      weights,
    );

    expect(result.derived.swellEffectiveHeightM).toBeCloseTo(0.75, 10); // 1.0 * 0.75
    expect(result.derived.energyKj).toBeCloseTo(84.375, 5); // 15 * 0.75² * 10
    expect(result.derived.seaCondition).toBe("organizzato");
    expect(result.risk.color).toBe("verde");
    expect(result.risk.vetoTriggered).toBe(false);
    expect(result.risk.vetoReason).toBeNull();
  });

  it("onda pericolosa attiva il veto, colore rosso a prescindere dal resto", () => {
    const result = computeSurfHour(
      platamona,
      {
        windSpeedKt: 3, // vento verde
        windDirectionDeg: 20,
        swellWaveHeightM: 2.0,
        swellWaveDirectionDeg: 20, // effettiva 2.0*0.75=1.5 → banda pericolosa
        swellWavePeriodS: 12, // periodo verde
        windWaveHeightM: 0.1,
      },
      thresholds,
      weights,
    );

    expect(result.derived.swellEffectiveHeightM).toBeCloseTo(1.5, 10);
    expect(result.risk.color).toBe("rosso");
    expect(result.risk.vetoTriggered).toBe(true);
    expect(result.risk.vetoReason).toBe("onda");
  });

  it("swell fuori dalla finestra di esposizione non conta: trattato come piatto", () => {
    const result = computeSurfHour(
      platamona,
      {
        windSpeedKt: 5,
        windDirectionDeg: 20,
        swellWaveHeightM: 1.5, // sarebbe una bella onda...
        swellWaveDirectionDeg: 200, // ...ma arriva da fuori la finestra 0-45°
        swellWavePeriodS: 10,
        windWaveHeightM: 0.1,
      },
      thresholds,
      weights,
    );

    expect(result.derived.swellEffectiveHeightM).toBe(0);
    expect(result.derived.energyKj).toBe(0);
  });

  it("classifica il vento correttamente (onshore/cross-shore/offshore) per scegliere la banda", () => {
    const offshore = computeSurfHour(
      platamona,
      {
        windSpeedKt: 12, // rosso in banda offshore (>=10)
        windDirectionDeg: 200, // opposto al bearing 20 → offshore
        swellWaveHeightM: 1.0,
        swellWaveDirectionDeg: 20,
        swellWavePeriodS: 10,
        windWaveHeightM: 0.1,
      },
      thresholds,
      weights,
    );
    // vento offshore rosso pesa 0.35*2=0.7, resto verde → punteggio 0.7 → arrotonda a 1 (giallo)
    expect(offshore.risk.score).toBeCloseTo(0.7, 10);
    expect(offshore.risk.color).toBe("giallo");
  });

  it("toleranceFraction allarga le bande solo per la scansione finestra migliore", () => {
    const input = {
      windSpeedKt: 8, // vento verde
      windDirectionDeg: 20,
      swellWaveHeightM: 1.0933, // *0.75 (schermatura NE) *1.0 (sabbia) ≈ 0.82 percepiti
      swellWaveDirectionDeg: 20,
      swellWavePeriodS: 10, // periodo verde
      windWaveHeightM: 0.2,
    };

    const strict = computeSurfHour(platamona, input, thresholds, weights);
    expect(strict.risk.score).toBeGreaterThan(0); // onda in banda giallo (0.8-1.0)

    const tolerant = computeSurfHour(platamona, input, thresholds, weights, 0.05);
    expect(tolerant.risk.score).toBeLessThan(strict.risk.score); // 0.82 rientra nel verde allargato (0.38-0.84)
    expect(tolerant.risk.color).toBe("verde");
  });

  it("con tolleranza un'ora rossa resta rossa (punteggio e veto)", () => {
    // vento offshore 10,3 kt e qualità rossi; onda 0,82 e periodo 7,8 gialli che la tolleranza
    // farebbe verdi: punteggio 1,55 (rosso) senza tolleranza, sarebbe sceso a 1,1 (giallo)
    const input = {
      windSpeedKt: 10.3,
      windDirectionDeg: 200,
      swellWaveHeightM: 1.0933,
      swellWaveDirectionDeg: 20,
      swellWavePeriodS: 7.8,
      windWaveHeightM: 0.7,
    };
    expect(computeSurfHour(platamona, input, thresholds, weights).risk.color).toBe("rosso");
    expect(computeSurfHour(platamona, input, thresholds, weights, 0.05).risk.color).toBe("rosso");

    // onda 1,03 m percepiti (veto Beginner): rosso anche nella scansione
    const big = { ...input, windSpeedKt: 3, swellWaveHeightM: 1.03 / 0.75, swellWavePeriodS: 10 };
    const tolerant = computeSurfHour(platamona, big, thresholds, weights, 0.05);
    expect(tolerant.risk.color).toBe("rosso");
    expect(tolerant.risk.vetoTriggered).toBe(true);
  });

  it("periodo sotto 5s = non surfabile: rosso anche se onda e vento sono buoni, senza veto", () => {
    // caso reale Platamona: 0.48m, 3s, 4kt offshore → prima usciva VERDE dalla media
    const result = computeSurfHour(
      { ...platamona, bottomType: "roccia" },
      {
        windSpeedKt: 4,
        windDirectionDeg: 200, // offshore
        swellWaveHeightM: 0.46,
        swellWaveDirectionDeg: 20,
        swellWavePeriodS: 3.1,
        windWaveHeightM: 0.02,
      },
      thresholds,
      weights,
    );
    expect(result.risk.color).toBe("rosso");
    expect(result.risk.vetoTriggered).toBe(false);
    expect(result.risk.vetoReason).toBe("periodo_corto");
  });

  it("mare piatto (coda bassa dell'onda) = rosso anche con vento e periodo buoni, senza veto", () => {
    const result = computeSurfHour(
      platamona,
      {
        windSpeedKt: 3,
        windDirectionDeg: 200,
        swellWaveHeightM: 0.2,
        swellWaveDirectionDeg: 20,
        swellWavePeriodS: 10,
        windWaveHeightM: 0,
      },
      thresholds,
      weights,
    );
    expect(result.risk.color).toBe("rosso");
    expect(result.risk.vetoTriggered).toBe(false);
    expect(result.risk.vetoReason).toBe("mare_piatto");
  });

  it("nothingToSurfReason riconosce solo mare piatto e periodo corto", () => {
    expect(nothingToSurfReason("mare_piatto")).toBe("mare_piatto");
    expect(nothingToSurfReason("periodo_corto")).toBe("periodo_corto");
    expect(nothingToSurfReason("onda")).toBeNull();
    expect(nothingToSurfReason("dati_mancanti")).toBeNull();
    expect(nothingToSurfReason(null)).toBeNull();
  });
});

describe("copertura per direzione (swellCoverage)", () => {
  const input = {
    windSpeedKt: 8,
    windDirectionDeg: 20,
    swellWaveHeightM: 1.0,
    swellWaveDirectionDeg: 20,
    swellWavePeriodS: 10,
    windWaveHeightM: 0.2,
  };
  const half = Array.from({ length: 72 }, () => 0.5);

  it("se c'è, sostituisce la tabella dell'Asinara (0,5 invece di 0,75)", () => {
    const withAsinara = computeSurfHour(platamona, input, thresholds, weights);
    const withCoverage = computeSurfHour({ ...platamona, swellCoverage: half }, input, thresholds, weights);
    expect(withAsinara.derived.swellEffectiveHeightM).toBeCloseTo(0.75);
    expect(withCoverage.derived.swellEffectiveHeightM).toBeCloseTo(0.5);
  });

  it("null = come prima", () => {
    const result = computeSurfHour({ ...platamona, swellCoverage: null }, input, thresholds, weights);
    expect(result.derived.swellEffectiveHeightM).toBeCloseTo(0.75);
  });

  it("fuori dal settore swell l'onda resta zero, qualunque sia la copertura", () => {
    const result = computeSurfHour(
      { ...platamona, swellCoverage: half },
      { ...input, swellWaveDirectionDeg: 270 },
      thresholds,
      weights,
    );
    expect(result.derived.swellEffectiveHeightM).toBe(0);
  });
});
