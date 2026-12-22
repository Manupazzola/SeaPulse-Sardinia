import { describe, expect, it } from "vitest";
import { combineWaveHeights, DEFAULT_WIND_SEA_EXPOSURE, windSeaAtSpot, windSeaExposure, windSeaOverrides } from "./windSea";

describe("windSea", () => {
  it("dal 22/12/2026 tutti gli spot hanno la quota di partenza 0,25 (decisione dell'autore)", () => {
    expect(DEFAULT_WIND_SEA_EXPOSURE).toBe(0.25);
    expect(windSeaExposure("platamona-torretta")).toBe(0.25);
    expect(windSeaExposure("porto-ferro")).toBe(0.25);
    expect(windSeaExposure("spot-mai-visto")).toBe(0.25);
    expect(windSeaOverrides()).toEqual([]); // la Torretta coincide con la quota di partenza
  });

  it("vento offshore: nessun mare di vento a riva", () => {
    expect(windSeaAtSpot(2, 200, 20, 0.25)).toBe(0); // da 200°, bearing 20° ⇒ offshore
  });

  it("vento al traverso o onshore: quota × esposizione", () => {
    expect(windSeaAtSpot(2.02, 301, 20, 0.25)).toBeCloseTo(0.505, 10); // scarto 79° ⇒ cross-shore
    expect(windSeaAtSpot(1, 20, 20, 0.25)).toBeCloseTo(0.25, 10);
  });

  it("esposizione 0: mai mare di vento", () => {
    expect(windSeaAtSpot(3, 20, 20, 0)).toBe(0);
  });

  it("somma in energia", () => {
    expect(combineWaveHeights(0.3, 0.4)).toBeCloseTo(0.5, 10);
    expect(combineWaveHeights(0, 0.4)).toBeCloseTo(0.4, 10);
  });
});
