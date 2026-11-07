import { describe, expect, it } from "vitest";
import { waveIntensityBand } from "./waveIntensity";

describe("waveIntensityBand", () => {
  it("segue le 6 fasce: piatto<0.2, piccola 0.2-0.7, media 0.7-1.5, formata 1.5-2.5, grande 2.5-3.5, molto-grande>=3.5", () => {
    expect(waveIntensityBand(0)).toBe("piatto");
    expect(waveIntensityBand(0.19)).toBe("piatto");
    expect(waveIntensityBand(0.2)).toBe("piccola");
    expect(waveIntensityBand(0.69)).toBe("piccola");
    expect(waveIntensityBand(0.7)).toBe("media");
    expect(waveIntensityBand(1.49)).toBe("media");
    expect(waveIntensityBand(1.5)).toBe("formata");
    expect(waveIntensityBand(2.49)).toBe("formata");
    expect(waveIntensityBand(2.5)).toBe("grande");
    expect(waveIntensityBand(3.49)).toBe("grande");
    expect(waveIntensityBand(3.5)).toBe("molto-grande");
    expect(waveIntensityBand(6)).toBe("molto-grande");
  });
});
