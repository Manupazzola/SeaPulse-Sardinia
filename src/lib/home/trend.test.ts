import { describe, expect, it } from "vitest";
import { computeTrend } from "./trend";

describe("computeTrend", () => {
  it("null se manca uno dei due valori", () => {
    expect(computeTrend(null, 1)).toBeNull();
    expect(computeTrend(1, null)).toBeNull();
  });

  it("stabile sotto la soglia di rumore (0,03m)", () => {
    expect(computeTrend(1.0, 1.02)).toBe("stabile");
    expect(computeTrend(1.0, 0.98)).toBe("stabile");
  });

  it("crescita/calo sopra la soglia", () => {
    expect(computeTrend(1.0, 1.1)).toBe("crescita");
    expect(computeTrend(1.0, 0.8)).toBe("calo");
  });
});
