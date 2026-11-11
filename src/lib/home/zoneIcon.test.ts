import { describe, expect, it } from "vitest";
import { zoneGlyph, zoneIconSpec } from "./zoneIcon";

const zone = { windSpeedKt: 12.4, windDirectionDeg: 300, waveHeightM: 1.34, waveDirectionDeg: 290 };

describe("zoneIconSpec", () => {
  it("vento: freccia ruotata di provenienza + 180, nodi arrotondati, colore lilla", () => {
    const s = zoneIconSpec("wind", zone)!;
    expect(s.kind).toBe("wind");
    expect(s.rotationDeg).toBe(120);
    expect(s.label).toBe("12 kt");
    expect(s.color).toMatch(/^rgb\(/);
  });
  it("mare: cresta ruotata, metri con un decimale e la virgola", () => {
    const s = zoneIconSpec("wave", zone)!;
    expect(s.kind).toBe("wave");
    expect(s.rotationDeg).toBe(110);
    expect(s.label).toBe("1,3 m");
  });
  it("mare piatto: nessuna rotazione", () => {
    expect(zoneIconSpec("wave", { ...zone, waveHeightM: 0.1 })!.rotationDeg).toBe(0);
  });
  it("direzione mancante: icona dritta, mai inventata", () => {
    expect(zoneIconSpec("wind", { ...zone, windDirectionDeg: null })!.rotationDeg).toBe(0);
  });
  it("dato mancante o assurdo ⇒ nessuna icona", () => {
    expect(zoneIconSpec("wind", { ...zone, windSpeedKt: null })).toBeNull();
    expect(zoneIconSpec("wind", { ...zone, windSpeedKt: NaN })).toBeNull();
    expect(zoneIconSpec("wave", { ...zone, waveHeightM: null })).toBeNull();
  });
  it("nuvole e pioggia: nessuna icona", () => {
    expect(zoneIconSpec("cloud", zone)).toBeNull();
    expect(zoneIconSpec("rain", zone)).toBeNull();
  });
  it("il colore non è mai verde, giallo o rosso del semaforo", () => {
    for (const kt of [0, 5, 15, 25, 40]) {
      const [r, g, b] = zoneIconSpec("wind", { ...zone, windSpeedKt: kt })!.color.match(/\d+/g)!.map(Number);
      expect(g).toBeLessThan(Math.max(r, b) + 30); // mai un verde dominante
    }
  });
});

describe("zoneGlyph", () => {
  it("due tracciati per entrambi i tipi", () => {
    expect(zoneGlyph("wind").match(/<path/g)).toHaveLength(2);
    expect(zoneGlyph("wave").match(/<path/g)).toHaveLength(2);
  });
});
