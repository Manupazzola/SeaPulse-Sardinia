import { describe, expect, it } from "vitest";
import { isHeavyEnergy, waveEnergyKj } from "./energy";

describe("waveEnergyKj", () => {
  it("applica 15 × altezza² × periodo", () => {
    expect(waveEnergyKj(1, 10)).toBeCloseTo(150, 10); // ~punchy
    expect(waveEnergyKj(2, 12)).toBeCloseTo(720, 10);
  });
});

describe("isHeavyEnergy", () => {
  it("scatta l'avviso a partire da 1000 kJ", () => {
    expect(isHeavyEnergy(999)).toBe(false);
    expect(isHeavyEnergy(1000)).toBe(true);
    expect(isHeavyEnergy(1500)).toBe(true);
  });
});
