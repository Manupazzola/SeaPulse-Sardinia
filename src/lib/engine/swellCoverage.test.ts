import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { COVERAGE_POINTS, isSwellCoverage, swellCoverageFactor, swellCoverageOrNull } from "./swellCoverage";
import { COVERAGE_CSV_PATH, parseCoverageCsv } from "@/lib/spots/coverageCsv";

const flat = (f: number) => Array.from({ length: COVERAGE_POINTS }, () => f);

describe("swellCoverageFactor", () => {
  const ramp = Array.from({ length: COVERAGE_POINTS }, (_, i) => i / 100); // 0, 0.01, … 0.71

  it("sul punto della tabella dà il valore della tabella", () => {
    expect(swellCoverageFactor(ramp, 0)).toBeCloseTo(0);
    expect(swellCoverageFactor(ramp, 5)).toBeCloseTo(0.01);
    expect(swellCoverageFactor(ramp, 315)).toBeCloseTo(0.63);
  });

  it("tra due punti interpola in modo lineare", () => {
    expect(swellCoverageFactor(ramp, 2.5)).toBeCloseTo(0.005);
    expect(swellCoverageFactor(ramp, 316)).toBeCloseTo(0.632);
  });

  it("è circolare: tra 355° e 0° interpola, 360° vale 0°, i gradi negativi tornano nel cerchio", () => {
    expect(swellCoverageFactor(ramp, 357.5)).toBeCloseTo(0.355); // metà tra 0,71 e 0
    expect(swellCoverageFactor(ramp, 360)).toBeCloseTo(0);
    expect(swellCoverageFactor(ramp, -5)).toBeCloseTo(0.71);
    expect(swellCoverageFactor(ramp, 725)).toBeCloseTo(0.01);
  });
});

describe("isSwellCoverage / swellCoverageOrNull", () => {
  it("accetta solo 72 numeri tra 0 e 1", () => {
    expect(isSwellCoverage(flat(0.5))).toBe(true);
    expect(isSwellCoverage(flat(0.5).slice(1))).toBe(false);
    expect(isSwellCoverage([...flat(0.5).slice(1), 1.2])).toBe(false);
    expect(isSwellCoverage([...flat(0.5).slice(1), null])).toBe(false);
    expect(isSwellCoverage(null)).toBe(false);
    expect(isSwellCoverage("0.5")).toBe(false);
  });

  it("un valore strano dal DB vale «nessuna copertura»", () => {
    expect(swellCoverageOrNull(flat(1))).toHaveLength(COVERAGE_POINTS);
    expect(swellCoverageOrNull({ a: 1 })).toBeNull();
    expect(swellCoverageOrNull(undefined)).toBeNull();
  });
});

// I casi scritti dall'autore in `_copertura_per_Claude_Code.txt` (punto 6), sul suo CSV:
// swell di 4 m al largo, altezza che arriva allo spot.
describe("copertura dal CSV dell'autore", () => {
  const { bySlug, skipped } = parseCoverageCsv(readFileSync(COVERAGE_CSV_PATH, "utf8"));
  const at = (slug: string, deg: number) => 4 * swellCoverageFactor(bySlug.get(slug)!, deg);

  it("legge una riga mare_lungo per spot, 72 fattori validi", () => {
    expect(bySlug.size).toBeGreaterThanOrEqual(70);
    for (const factors of bySlug.values()) expect(isSwellCoverage(factors)).toBe(true);
  });

  it("uno spot non calcolato (righe vuote) non ha copertura", () => {
    expect(skipped).toContain("capicciolu");
    expect(bySlug.has("capicciolu")).toBe(false);
  });

  it.each([
    ["la-speranza", 315, 1.1],
    ["la-speranza", 225, 4.0],
    ["putzu-idu", 315, 0.5],
    ["capo-mannu", 315, 3.2],
    ["platamona-beachbreak", 315, 1.3],
  ])("%s, 4 m da %i° ⇒ circa %f m", (slug, deg, expected) => {
    // i numeri del file sono arrotondati ("circa"): tolleranza di 10 cm
    expect(Math.abs(at(slug, deg) - expected)).toBeLessThanOrEqual(0.1);
  });
});
