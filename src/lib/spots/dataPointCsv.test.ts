import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { isSwellCoverage, swellCoverageFactor } from "@/lib/engine/swellCoverage";
import { COVERAGE_V2_CSV_PATH, parseCoverageCsv } from "./coverageCsv";
import { DATA_POINT_CSV_PATH, parseDataPointCsv } from "./dataPointCsv";

const HEADER = "codice,nome,nodo_da_usare_lat,nodo_da_usare_lon,cambia_nodo,distanza_spot_nodo_km,nota";

describe("parseDataPointCsv", () => {
  it("tiene solo gli spot che cambiano nodo; virgolette e virgole nei testi non spostano le colonne", () => {
    const points = parseDataPointCsv(
      [HEADER, 'a,"Spot, A",40.1,8.4,no,"5,7",', 'b,Spot B,39.9375,9.75,sì,"5,4","nota, con virgola"'].join("\n"),
    );
    expect([...points]).toEqual([["b", { lat: 39.9375, lng: 9.75 }]]);
  });

  it("un nodo mancante o fuori zona ferma tutto: mai un punto di ripiego", () => {
    expect(() => parseDataPointCsv([HEADER, "b,Spot B,,9.75,sì,,"].join("\n"))).toThrow(/nodo non valido/);
    expect(() => parseDataPointCsv([HEADER, "b,Spot B,45.5,9.75,sì,,"].join("\n"))).toThrow(/nodo non valido/);
    expect(() => parseDataPointCsv([HEADER, "b,Spot B,39.9,9.75,forse,,"].join("\n"))).toThrow(/cambia_nodo/);
    expect(() => parseDataPointCsv("codice,nome\nb,Spot B")).toThrow(/intestazione/);
  });
});

// I due file della seconda consegna dell'autore (15/11/2026), così come sono.
describe("seconda consegna: punti dati e copertura v2 degli 8 spot", () => {
  const points = parseDataPointCsv(readFileSync(DATA_POINT_CSV_PATH, "utf8"));
  const coverage = parseCoverageCsv(readFileSync(COVERAGE_V2_CSV_PATH, "utf8"));

  it("cambiano nodo La Capannina, S'Ena 'e Sa Chitta, Capicciolu e Li Putzi", () => {
    expect(Object.fromEntries(points)).toEqual({
      "la-capannina": { lat: 39.9375, lng: 9.75 },
      "s-ena-e-sa-chitta": { lat: 40.5625, lng: 9.83333 },
      capicciolu: { lat: 41.27083, lng: 9.16667 },
      "li-putzi": { lat: 41.14583, lng: 8.79167 },
    });
  });

  it("copertura v2: una riga per spot (senza «variante»), 72 fattori validi, nessuna scartata", () => {
    expect([...coverage.bySlug.keys()].sort()).toEqual(
      ["baia-azzurra", "capicciolu", "la-capannina", "li-putzi", "racca-point", "s-ena-e-sa-chitta", "sa-tonnara", "scivu"],
    );
    expect(coverage.skipped).toEqual([]);
    for (const factors of coverage.bySlug.values()) expect(isSwellCoverage(factors)).toBe(true);
  });

  it("i fattori v2 sono riferiti proprio al nodo che lo spot userà", () => {
    for (const [slug, point] of points) expect(coverage.nodeBySlug.get(slug)).toEqual(point);
  });

  it("Scivu: maestrale e ponente pieni, grecale quasi niente", () => {
    const scivu = coverage.bySlug.get("scivu")!;
    expect(swellCoverageFactor(scivu, 0)).toBe(1);
    expect(swellCoverageFactor(scivu, 45)).toBeCloseTo(0.16, 2);
    expect(swellCoverageFactor(scivu, 270)).toBeGreaterThan(0.95);
  });
});
