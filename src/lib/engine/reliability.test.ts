import { describe, expect, it } from "vitest";
import { forecastReliability } from "./reliability";

describe("forecastReliability", () => {
  it("alta sotto le 24h", () => {
    expect(forecastReliability(0)).toBe("alta");
    expect(forecastReliability(23)).toBe("alta");
  });

  it("media tra 24h e 72h", () => {
    expect(forecastReliability(24)).toBe("media");
    expect(forecastReliability(71)).toBe("media");
  });

  it("bassa da 72h in su", () => {
    expect(forecastReliability(72)).toBe("bassa");
    expect(forecastReliability(200)).toBe("bassa");
  });
});
