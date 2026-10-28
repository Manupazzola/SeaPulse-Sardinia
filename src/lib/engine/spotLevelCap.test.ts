import { describe, expect, it } from "vitest";
import { capRiskColor } from "./spotLevelCap";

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

  it("Surfer e altri spot: invariati", () => {
    const wind = { speedKt: 20, directionDeg: 315 };
    expect(capRiskColor(T, "praticante", "verde", wind)).toBe("verde");
    expect(capRiskColor("porto-ferro", "principiante", "verde", wind)).toBe("verde");
  });
});
