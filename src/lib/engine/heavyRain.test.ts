import { describe, expect, it } from "vitest";
import { lightRainNotice, rainAlert, rainLevel } from "./heavyRain";

describe("rainLevel", () => {
  it("sotto 8 mm/h nessun livello (la pioggerella non conta)", () => {
    expect([null, 0, 0.5, 3, 7.9].map(rainLevel)).toEqual([null, null, null, null, null]);
  });
  it("forte da 8, intensa da 10", () => {
    expect(rainLevel(8)).toBe("heavy");
    expect(rainLevel(9.9)).toBe("heavy");
    expect(rainLevel(10)).toBe("very-heavy");
    expect(rainLevel(25)).toBe("very-heavy");
  });
});

describe("rainAlert", () => {
  it("nessuna ora sopra soglia → nessun avviso", () => {
    expect(rainAlert([0, 1, 2, 7.9, null, 0, 0])).toBeNull();
  });
  it("pioggia forte all'ora scelta → 'now', con la durata del blocco", () => {
    expect(rainAlert([8, 9, 2, 12])).toEqual({ kind: "now", fromOffset: 0, toOffset: 1, level: "heavy" });
  });
  it("nelle ore dopo → 'soon', livello massimo del blocco", () => {
    expect(rainAlert([0, 1, 8, 11, 2])).toEqual({ kind: "soon", fromOffset: 2, toOffset: 3, level: "very-heavy" });
  });
  it("oltre le 6 ore non avvisa", () => {
    expect(rainAlert([0, 0, 0, 0, 0, 0, 0, 12])).toBeNull();
    expect(rainAlert([0, 0, 0, 0, 0, 0, 8])?.kind).toBe("soon");
  });
});

describe("lightRainNotice", () => {
  it("serve una pioggia che dura: 2 ore di fila ≥ 0,3 mm/h", () => {
    expect(lightRainNotice([0, 0.5, 0, 0.5, 0, 0.29, 0.29])).toBeNull();
    expect(lightRainNotice([0, 0.3, 0.2, 0.3])).toBeNull();
    expect(lightRainNotice([0, 0.3, 0.4, 0])).toEqual({ kind: "soon", fromOffset: 1, toOffset: 2, level: "light" });
  });
  it("salta uno spruzzo isolato e trova il blocco dopo", () => {
    expect(lightRainNotice([0.6, 0, 0.5, 0.5, 0.5])).toEqual({ kind: "soon", fromOffset: 2, toOffset: 4, level: "light" });
  });
  it("all'ora scelta → 'now'; oltre le 6 ore non avvisa", () => {
    expect(lightRainNotice([1, 1, 0])?.kind).toBe("now");
    expect(lightRainNotice([0, 0, 0, 0, 0, 0, 0, 1, 1])).toBeNull();
  });
});
