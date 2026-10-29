import { describe, expect, it } from "vitest";
import { asinaraShieldingFactor, effectiveSwellHeight } from "./shielding";

describe("asinaraShieldingFactor", () => {
  it("applica i fattori esatti del brief per ogni banda", () => {
    expect(asinaraShieldingFactor(330)).toBe(0.2); // 315-345 NW
    expect(asinaraShieldingFactor(350)).toBe(0.45); // 345-000
    expect(asinaraShieldingFactor(20)).toBe(0.75); // 000-045 NE
    expect(asinaraShieldingFactor(60)).toBe(0.95); // 045-090 E
    expect(asinaraShieldingFactor(180)).toBe(1.0); // fuori range
  });

  it("gestisce input fuori [0,360)", () => {
    expect(asinaraShieldingFactor(-10)).toBe(0.45); // equivalente a 350
    expect(asinaraShieldingFactor(380)).toBe(0.75); // equivalente a 20
    expect(asinaraShieldingFactor(360)).toBe(0.75); // = 0°, come 0
  });

  it("bordi delle bande: estremo inferiore incluso, superiore escluso", () => {
    expect(asinaraShieldingFactor(314.9)).toBe(1.0);
    expect(asinaraShieldingFactor(315)).toBe(0.2);
    expect(asinaraShieldingFactor(344.9)).toBe(0.2);
    expect(asinaraShieldingFactor(345)).toBe(0.45);
    expect(asinaraShieldingFactor(359.9)).toBe(0.45);
    expect(asinaraShieldingFactor(0)).toBe(0.75);
    expect(asinaraShieldingFactor(45)).toBe(0.95);
    expect(asinaraShieldingFactor(90)).toBe(1.0);
  });
});

describe("effectiveSwellHeight", () => {
  it("non tocca l'altezza se lo spot non ha schermatura", () => {
    expect(effectiveSwellHeight(1.5, 20, false)).toBe(1.5);
  });

  it("applica il fattore se lo spot è schermato", () => {
    expect(effectiveSwellHeight(2, 20, true)).toBeCloseTo(1.5, 10); // 2 * 0.75
  });
});
