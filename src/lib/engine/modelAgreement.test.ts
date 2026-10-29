import { describe, expect, it } from "vitest";
import { waveAgreement, windAgreement } from "./modelAgreement";

const w = (speedKt: number | null, dirDeg: number | null) => ({ speedKt, dirDeg });

describe("windAgreement", () => {
  it("null con meno di due modelli col dato", () => {
    expect(windAgreement([])).toBeNull();
    expect(windAgreement([w(10, 270)])).toBeNull();
    expect(windAgreement([w(10, 270), w(null, null), w(12, null)])).toBeNull();
  });

  it("buono entro 4 kt e 30°", () => {
    expect(windAgreement([w(10, 270), w(14, 300), w(12, 285)])).toEqual({
      level: "buono",
      models: 3,
      speedSpreadKt: 4,
      dirSpreadDeg: 30,
    });
  });

  it("medio entro 8 kt e 60°", () => {
    expect(windAgreement([w(10, 270), w(18, 280)])?.level).toBe("medio");
    expect(windAgreement([w(10, 270), w(11, 330)])?.level).toBe("medio");
  });

  it("scarso oltre 8 kt o oltre 60°", () => {
    expect(windAgreement([w(10, 270), w(18.5, 270)])?.level).toBe("scarso");
    expect(windAgreement([w(10, 270), w(10, 331)])?.level).toBe("scarso");
  });

  it("direzione calcolata a cavallo del nord", () => {
    expect(windAgreement([w(10, 350), w(10, 15)])?.dirSpreadDeg).toBe(25);
  });

  it("tre modelli attorno al nord (355°, 360°, 5°): 10° di scarto, buono", () => {
    expect(windAgreement([w(10, 355), w(10, 360), w(10, 5)])).toMatchObject({ level: "buono", dirSpreadDeg: 10 });
    expect(windAgreement([w(10, 360), w(10, 0)])?.dirSpreadDeg).toBe(0);
  });

  it("sotto 6 kt in un modello la direzione non conta", () => {
    const r = windAgreement([w(3, 0), w(5, 180)]);
    expect(r).toMatchObject({ level: "buono", dirSpreadDeg: null });
  });

  it("conta solo i modelli col dato", () => {
    expect(windAgreement([w(10, 270), w(null, null), w(11, 275)])?.models).toBe(2);
  });
});

describe("waveAgreement", () => {
  it("null se manca un modello", () => {
    expect(waveAgreement(1, null)).toBeNull();
    expect(waveAgreement(null, 1)).toBeNull();
  });

  it("onda piccola: decide la differenza in metri", () => {
    expect(waveAgreement(0.2, 0.5)?.level).toBe("buono"); // 0,3 m anche se è il 86%
    expect(waveAgreement(0.2, 0.8)?.level).toBe("medio");
    expect(waveAgreement(0.2, 0.9)?.level).toBe("scarso");
  });

  it("onda grande: decide la frazione dell'altezza media", () => {
    expect(waveAgreement(3, 3.6)?.level).toBe("buono"); // 0,6 m = 18%
    expect(waveAgreement(2, 3)?.level).toBe("medio"); // 1 m = 40%
    expect(waveAgreement(1.5, 3)?.level).toBe("scarso"); // 1,5 m = 67%
  });

  it("mare piatto in entrambi: buono", () => {
    expect(waveAgreement(0, 0)).toEqual({ level: "buono", models: 2, heightDiffM: 0 });
  });
});
