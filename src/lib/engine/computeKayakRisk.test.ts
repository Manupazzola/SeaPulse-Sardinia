import { describe, expect, it } from "vitest";
import { computeKayakHour, type KayakThresholdSet, type KayakZoneConfig } from "./computeKayakRisk";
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

// Soglie kayak/SUP esatte da supabase/seed.sql, livello principiante.
const thresholds: KayakThresholdSet = {
  vento: [band("verde", null, 5), band("giallo", 5, 8), band("rosso", 8, null, true)],
  corrente: [band("verde", null, 0.5), band("giallo", 0.5, 1.0), band("rosso", 1.0, null, true)],
  onda: [band("verde", null, 0.3), band("giallo", 0.3, 0.5), band("rosso", 0.5, null)],
};

const weights: VariableWeight[] = [
  { variableCode: "vento", weight: 0.4 },
  { variableCode: "corrente", weight: 0.35 },
  { variableCode: "onda", weight: 0.25 },
];

// Zona Nord (esposta, bearing 000°, nessuna schermatura).
const nord: KayakZoneConfig = { bearingDeg: 0, hasAsinaraShielding: false };
// Sotto-zona Porto Torres, stesso bearing, dentro il Golfo Asinara.
const portoTorres: KayakZoneConfig = { bearingDeg: 0, hasAsinaraShielding: true };

describe("computeKayakHour", () => {
  it("giornata calma: tutto verde", () => {
    const result = computeKayakHour(
      nord,
      {
        windSpeedKt: 3,
        windDirectionDeg: 0, // onshore
        waveHeightM: 0.2,
        waveDirectionDeg: 90,
        oceanCurrentVelocityKmh: 0.5, // ~0.27kt
      },
      thresholds,
      weights,
    );
    expect(result.color).toBe("verde");
    expect(result.vetoTriggered).toBe(false);
  });

  it("vento offshore rosso attiva il veto condizionale", () => {
    const result = computeKayakHour(
      nord,
      {
        windSpeedKt: 10, // rosso
        windDirectionDeg: 180, // opposto al bearing 0 → offshore
        waveHeightM: 0.1,
        waveDirectionDeg: 90,
        oceanCurrentVelocityKmh: 0.1,
      },
      thresholds,
      weights,
    );
    expect(result.color).toBe("rosso");
    expect(result.vetoTriggered).toBe(true);
    expect(result.vetoReason).toBe("vento");
  });

  it("vento onshore rosso NON attiva il veto: solo punteggio pesato", () => {
    const result = computeKayakHour(
      nord,
      {
        windSpeedKt: 10, // rosso, ma...
        windDirectionDeg: 0, // ...onshore (stesso bearing) → nessun veto
        waveHeightM: 0.1,
        waveDirectionDeg: 90,
        oceanCurrentVelocityKmh: 0.1,
      },
      thresholds,
      weights,
    );
    // vento rosso pesa 0.40*2=0.8, resto verde → punteggio 0.8 → arrotonda a 1 (giallo)
    expect(result.vetoTriggered).toBe(false);
    expect(result.score).toBeCloseTo(0.8, 10);
    expect(result.color).toBe("giallo");
  });

  it("corrente rossa è sempre veto, indipendentemente dalla direzione del vento", () => {
    const result = computeKayakHour(
      nord,
      {
        windSpeedKt: 1,
        windDirectionDeg: 0,
        waveHeightM: 0.1,
        waveDirectionDeg: 90,
        oceanCurrentVelocityKmh: 3.0, // ~1.62kt → rosso
      },
      thresholds,
      weights,
    );
    expect(result.color).toBe("rosso");
    expect(result.vetoTriggered).toBe(true);
    expect(result.vetoReason).toBe("corrente");
  });

  it("la schermatura Asinara riduce l'onda effettiva nella sotto-zona Porto Torres", () => {
    const input = {
      windSpeedKt: 3,
      windDirectionDeg: 0,
      waveHeightM: 0.6, // grezzo: rosso (>=0.5)
      waveDirectionDeg: 20, // banda NE (0-45) → fattore 0.75
      oceanCurrentVelocityKmh: 0.1,
    };
    const exposed = computeKayakHour(nord, input, thresholds, weights);
    const sheltered = computeKayakHour(portoTorres, input, thresholds, weights);

    // stessa onda grezza, ma a Porto Torres l'onda effettiva (0.6*0.75=0.45)
    // scende sotto la soglia rossa (0.5) diventando giallo, mentre in zona
    // aperta resta rosso: la schermatura riduce concretamente il punteggio.
    expect(exposed.score).toBeGreaterThan(sheltered.score);
  });
});
