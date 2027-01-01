import { describe, expect, it } from "vitest";
import { capReason, capRiskColor } from "./spotLevelCap";

describe("capReason", () => {
  it("dice perché solo quando il tetto scatta", () => {
    const maestrale = { speedKt: 17.3, directionDeg: 301 };
    expect(capReason("platamona-torretta", "principiante", maestrale)).toBe("risk.cap.correnteForte");
    expect(capReason("platamona-torretta", "principiante", { speedKt: 14.9, directionDeg: 301 })).toBeNull();
    expect(capReason("platamona-torretta", "principiante", { speedKt: 20, directionDeg: 20 })).toBeNull();
    expect(capReason("platamona-torretta", "praticante", maestrale)).toBeNull();
    expect(capReason("porto-ferro", "principiante", maestrale)).toBeNull();
  });
});

const T = "platamona-torretta";

describe("capRiskColor", () => {
  it("Torretta, Beginner, maestrale ≥ 15 kt: rosso anche se il calcolo dà verde o giallo", () => {
    const wind = { speedKt: 17.3, directionDeg: 301 }; // 24/10 12 UTC
    expect(capRiskColor(T, "principiante", "verde", wind)).toBe("rosso");
    expect(capRiskColor(T, "principiante", "giallo", wind)).toBe("rosso");
    expect(capRiskColor(T, "principiante", "rosso", wind)).toBe("rosso");
  });

  it("soglia: 15 kt scatta, 14,9 no", () => {
    expect(capRiskColor(T, "principiante", "verde", { speedKt: 15, directionDeg: 315 })).toBe("rosso");
    expect(capRiskColor(T, "principiante", "verde", { speedKt: 14.9, directionDeg: 315 })).toBe("verde");
  });

  it("fuori dal settore NW il tetto non scatta", () => {
    expect(capRiskColor(T, "principiante", "verde", { speedKt: 20, directionDeg: 200 })).toBe("verde");
    expect(capRiskColor(T, "principiante", "verde", { speedKt: 20, directionDeg: 20 })).toBe("verde");
  });

  it("bordi del settore NW 292,5°–337,5° e direzioni fuori [0, 360)", () => {
    const at = (directionDeg: number) => capRiskColor(T, "principiante", "verde", { speedKt: 20, directionDeg });
    expect(at(292.5)).toBe("rosso");
    expect(at(337.5)).toBe("rosso");
    expect(at(292.4)).toBe("verde");
    expect(at(337.6)).toBe("verde");
    expect(at(-45)).toBe("rosso"); // = 315°
    expect(at(675)).toBe("rosso"); // = 315°
    expect(at(360)).toBe("verde"); // = 0°, N
  });

  it("Surfer e altri spot: invariati", () => {
    const wind = { speedKt: 20, directionDeg: 315 };
    expect(capRiskColor(T, "praticante", "verde", wind)).toBe("verde");
    expect(capRiskColor("porto-ferro", "principiante", "verde", wind)).toBe("verde");
  });
});

describe("Scivu: correnti di risacca col maestrale (scheda del 15/11/2026)", () => {
  const maestrale = { speedKt: 15, directionDeg: 315 };

  it("rosso per Beginner e Surfer da 15 kt, con la frase della scheda", () => {
    for (const level of ["principiante", "praticante"]) {
      expect(capRiskColor("scivu", level, "verde", maestrale)).toBe("rosso");
      expect(capRiskColor("scivu", level, "giallo", maestrale)).toBe("rosso");
      expect(capReason("scivu", level, maestrale)).toBe("risk.cap.correntiRisacca");
    }
  });

  it("sotto i 15 kt o fuori dal maestrale il colore non cambia", () => {
    expect(capRiskColor("scivu", "principiante", "verde", { speedKt: 14.9, directionDeg: 315 })).toBe("verde");
    expect(capRiskColor("scivu", "praticante", "giallo", { speedKt: 25, directionDeg: 270 })).toBe("giallo");
    expect(capReason("scivu", "principiante", { speedKt: 25, directionDeg: 90 })).toBeNull();
  });
});

describe("Platamona Beachbreak: corrente col maestrale (01/01/2027)", () => {
  const B = "platamona-beachbreak";

  it("Beginner rosso da 15 kt tra 280° e 337,5°, bordi inclusi, col motivo", () => {
    for (const directionDeg of [280, 290, 337.5]) {
      expect(capRiskColor(B, "principiante", "verde", { speedKt: 15, directionDeg })).toBe("rosso");
      expect(capReason(B, "principiante", { speedKt: 15, directionDeg })).toBe("risk.cap.correnteForte");
    }
  });

  it("sotto i 15 kt, fuori settore e per il Surfer non cambia niente", () => {
    expect(capRiskColor(B, "principiante", "verde", { speedKt: 14.9, directionDeg: 300 })).toBe("verde");
    expect(capRiskColor(B, "principiante", "verde", { speedKt: 20, directionDeg: 279 })).toBe("verde");
    expect(capRiskColor(B, "principiante", "verde", { speedKt: 20, directionDeg: 338 })).toBe("verde");
    expect(capRiskColor(B, "praticante", "verde", { speedKt: 20, directionDeg: 300 })).toBe("verde");
  });
});
