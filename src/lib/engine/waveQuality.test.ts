import { describe, expect, it } from "vitest";
import { windWaveToSwellRatio } from "./waveQuality";

describe("windWaveToSwellRatio", () => {
  it("calcola wind_wave / swell", () => {
    expect(windWaveToSwellRatio(0.4, 1)).toBeCloseTo(0.4, 10);
  });

  it("ritorna null se lo swell è piatto, mai Infinity", () => {
    expect(windWaveToSwellRatio(0.3, 0)).toBeNull();
  });
});
