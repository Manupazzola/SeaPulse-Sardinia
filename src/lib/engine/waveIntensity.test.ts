import { describe, expect, it } from "vitest";
import { waveIntensityColor } from "./waveIntensity";

describe("waveIntensityColor", () => {
  it("segue le 6 fasce: verde-chiaro<0.2, verde 0.2-0.7, blu 0.7-1.5, viola-chiaro 1.5-2.5, viola-scuro 2.5-3.5, rosso>=3.5", () => {
    expect(waveIntensityColor(0)).toBe("verde-chiaro");
    expect(waveIntensityColor(0.19)).toBe("verde-chiaro");
    expect(waveIntensityColor(0.2)).toBe("verde");
    expect(waveIntensityColor(0.69)).toBe("verde");
    expect(waveIntensityColor(0.7)).toBe("blu");
    expect(waveIntensityColor(1.49)).toBe("blu");
    expect(waveIntensityColor(1.5)).toBe("viola-chiaro");
    expect(waveIntensityColor(2.49)).toBe("viola-chiaro");
    expect(waveIntensityColor(2.5)).toBe("viola-scuro");
    expect(waveIntensityColor(3.49)).toBe("viola-scuro");
    expect(waveIntensityColor(3.5)).toBe("rosso");
    expect(waveIntensityColor(6)).toBe("rosso");
  });
});
