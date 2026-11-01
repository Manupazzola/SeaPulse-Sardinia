import { describe, expect, it } from "vitest";
import {
  INPUT_LIMITS,
  validKayakInput,
  validSurfInput,
  waveRiseTooFast,
  type RawKayakHour,
  type RawSurfHour,
} from "./inputValidity";
import { HEALTH_LIMITS } from "@/lib/pipeline/healthCheck";

const SURF: RawSurfHour = {
  windSpeedKt: 8,
  windDirectionDeg: 350,
  swellWaveHeightM: 1.2,
  swellWaveDirectionDeg: 10,
  swellWavePeriodS: 9,
  windWaveHeightM: 0.3,
};

const KAYAK: RawKayakHour = {
  windSpeedKt: 6,
  windDirectionDeg: 0,
  waveHeightM: 0.4,
  waveDirectionDeg: 360,
  oceanCurrentVelocityKmh: 0.8,
};

describe("validSurfInput", () => {
  it("lascia passare un'ora normale senza cambiarla", () => {
    expect(validSurfInput(SURF)).toEqual(SURF);
  });

  it("i bordi dei limiti sono validi (calma piatta, 360° da arrotondamento, 100 kt, 15 m)", () => {
    expect(validSurfInput({ ...SURF, windSpeedKt: 0, swellWaveHeightM: 0, windWaveHeightM: 0 })).not.toBeNull();
    expect(validSurfInput({ ...SURF, windDirectionDeg: 360, swellWaveDirectionDeg: 0 })).not.toBeNull();
    expect(validSurfInput({ ...SURF, windSpeedKt: 100, swellWaveHeightM: 15, swellWavePeriodS: 25 })).not.toBeNull();
  });

  it.each([
    ["vento null", { windSpeedKt: null }],
    ["direzione swell assente", { swellWaveDirectionDeg: undefined }],
    ["periodo NaN", { swellWavePeriodS: NaN }],
    ["onda infinita", { swellWaveHeightM: Infinity }],
    ["onda negativa", { swellWaveHeightM: -0.1 }],
    ["mare di vento negativo", { windWaveHeightM: -0.01 }],
    ["onda di 40 m", { swellWaveHeightM: 40 }],
    ["vento a 300 kt", { windSpeedKt: 300 }],
    ["vento negativo", { windSpeedKt: -1 }],
    ["periodo di 60 s", { swellWavePeriodS: 60 }],
    ["direzione vento a 400°", { windDirectionDeg: 400 }],
    ["direzione swell negativa", { swellWaveDirectionDeg: -10 }],
  ] as const)("%s ⇒ ora mancante", (_, patch) => {
    expect(validSurfInput({ ...SURF, ...patch })).toBeNull();
  });
});

describe("validKayakInput", () => {
  it("lascia passare un'ora normale (direzione 360 compresa)", () => {
    expect(validKayakInput(KAYAK)).toEqual(KAYAK);
  });

  it("la corrente non ha tetto, ma non può essere negativa o NaN", () => {
    expect(validKayakInput({ ...KAYAK, oceanCurrentVelocityKmh: 12 })).not.toBeNull();
    expect(validKayakInput({ ...KAYAK, oceanCurrentVelocityKmh: -0.1 })).toBeNull();
    expect(validKayakInput({ ...KAYAK, oceanCurrentVelocityKmh: NaN })).toBeNull();
  });

  it.each([
    ["onda null", { waveHeightM: null }],
    ["onda di 20 m", { waveHeightM: 20 }],
    ["vento a 150 kt", { windSpeedKt: 150 }],
    ["direzione onda a 361°", { waveDirectionDeg: 361 }],
  ] as const)("%s ⇒ ora mancante", (_, patch) => {
    expect(validKayakInput({ ...KAYAK, ...patch })).toBeNull();
  });
});

describe("waveRiseTooFast", () => {
  const h = (waveHeightM: number | null, swellWaveHeightM: number | null = 0.5, windWaveHeightM: number | null = 0.2) => ({
    waveHeightM,
    swellWaveHeightM,
    windWaveHeightM,
  });

  it("salita fino a 2 m in un'ora: credibile (cataclisma), oltre: errore del modello", () => {
    expect(waveRiseTooFast(h(1), h(3))).toBe(false); // +2,0 m
    expect(waveRiseTooFast(h(1), h(3.01))).toBe(true);
    expect(waveRiseTooFast(h(1, 0.5), h(1, 3))).toBe(true); // solo lo swell salta
    expect(waveRiseTooFast(h(1, 0.5, 0.2), h(1, 0.5, 2.5))).toBe(true); // solo il mare di vento
  });

  it("il calo non conta, anche brusco", () => {
    expect(waveRiseTooFast(h(6, 5, 3), h(1, 0.5, 0.2))).toBe(false);
  });

  it("senza ora precedente o con un dato assente nessun confronto", () => {
    expect(waveRiseTooFast(undefined, h(9))).toBe(false);
    expect(waveRiseTooFast(h(null, null, null), h(9, 9, 9))).toBe(false);
    expect(waveRiseTooFast(h(1, null), h(1, 8))).toBe(false);
  });
});

describe("INPUT_LIMITS", () => {
  it("coincidono con i limiti del controllo di fine giro della pipeline", () => {
    expect(INPUT_LIMITS.windKt).toEqual(HEALTH_LIMITS.windKt);
    expect(INPUT_LIMITS.waveHeightM).toEqual(HEALTH_LIMITS.waveHeightM);
    expect(INPUT_LIMITS.periodS).toEqual(HEALTH_LIMITS.swellPeriodS);
    expect(INPUT_LIMITS.seaTemperatureC).toEqual(HEALTH_LIMITS.seaTemperatureC);
  });
});
