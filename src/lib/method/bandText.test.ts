import { describe, expect, it } from "vitest";
import { bandRange, boundariesGoUp, compass, fmt, percent, sectorText, sortBands } from "./bandText";
import { ASINARA_SHIELDING_BANDS, asinaraShieldingFactor } from "@/lib/engine/shielding";

const band = (minValue: number | null, maxValue: number | null, minInclusive = true, maxInclusive = false) => ({
  minValue,
  maxValue,
  minInclusive,
  maxInclusive,
});

describe("bandText", () => {
  it("formatta i numeri all'italiana, al massimo due decimali", () => {
    expect(fmt(0.4)).toBe("0,4");
    expect(fmt(0.45)).toBe("0,45");
    expect(fmt(337.5)).toBe("337,5");
    expect(fmt(1000)).toBe("1000");
  });

  it("scrive le fasce in parole", () => {
    expect(bandRange(band(null, 10), "kt")).toBe("sotto 10 kt");
    expect(bandRange(band(10, 22), "kt")).toBe("da 10 a 22 kt");
    expect(bandRange(band(22, null, true, true), "kt")).toBe("da 22 kt in su");
    expect(bandRange(band(null, 1, true, true), "m")).toBe("fino a 1 m");
    expect(bandRange(band(1, null, false, true), "m")).toBe("oltre 1 m");
    expect(bandRange(band(1, 2, false, true), "s")).toBe("oltre 1 fino a 2 s");
    expect(bandRange(band(0.4, 0.8), "")).toBe("da 0,4 a 0,8");
  });

  it("ordina le bande e riconosce i confini che salgono", () => {
    const bands = [band(22, null, true, true), band(null, 10), band(10, 22)];
    expect(sortBands(bands).map((b) => b.minValue)).toEqual([null, 10, 22]);
    expect(boundariesGoUp(bands)).toBe(true);
    expect(boundariesGoUp([band(null, 10, true, true), band(10, null, false, true)])).toBe(false);
  });

  it("punti cardinali e settori", () => {
    expect(compass(0)).toBe("N");
    expect(compass(360)).toBe("N");
    expect(compass(337.5)).toBe("NNW");
    expect(compass(315)).toBe("NW");
    expect(compass(-45)).toBe("NW");
    expect(sectorText(337.5, 360)).toBe("337,5° (NNW) → 0° (N)");
  });

  it("pesi in percentuale", () => {
    expect(percent(0.35)).toBe("35%");
    expect(percent(0.15)).toBe("15%");
  });

  it("le bande esportate della schermatura sono quelle che il motore usa", () => {
    for (const b of ASINARA_SHIELDING_BANDS) {
      expect(asinaraShieldingFactor(b.fromDeg)).toBe(b.factor);
      expect(asinaraShieldingFactor((b.fromDeg + b.toDeg) / 2)).toBe(b.factor);
    }
    expect(asinaraShieldingFactor(180)).toBe(1);
  });
});
