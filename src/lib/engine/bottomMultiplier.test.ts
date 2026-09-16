import { describe, expect, it } from "vitest";
import { bottomMultiplier, perceivedWaveHeight } from "./bottomMultiplier";

describe("bottomMultiplier", () => {
  it("copre le 4 varianti presenti nei dati seed", () => {
    expect(bottomMultiplier("sabbia")).toBe(1.0);
    expect(bottomMultiplier("misto (sabbia prevalente)")).toBe(1.1);
    expect(bottomMultiplier("sabbia/roccia")).toBe(1.2);
    expect(bottomMultiplier("roccia")).toBe(1.4);
  });

  it("non è case-sensitive e ignora spazi ai bordi", () => {
    expect(bottomMultiplier(" Roccia ")).toBe(1.4);
  });

  it("lancia un errore per un tipo di fondale sconosciuto", () => {
    expect(() => bottomMultiplier("cemento")).toThrow();
  });
});

describe("perceivedWaveHeight", () => {
  it("applica il moltiplicatore all'altezza effettiva", () => {
    expect(perceivedWaveHeight(1, "roccia")).toBeCloseTo(1.4, 10);
    expect(perceivedWaveHeight(2, "sabbia")).toBeCloseTo(2, 10);
  });
});
