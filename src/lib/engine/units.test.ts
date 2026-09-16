import { describe, expect, it } from "vitest";
import { kmhToKnots } from "./units";

describe("kmhToKnots", () => {
  it("converte km/h in nodi dividendo per 1,852", () => {
    expect(kmhToKnots(1.852)).toBeCloseTo(1, 10);
    expect(kmhToKnots(37.04)).toBeCloseTo(20, 2);
  });

  it("gestisce lo zero", () => {
    expect(kmhToKnots(0)).toBe(0);
  });
});
