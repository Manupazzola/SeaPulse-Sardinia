import { describe, expect, it } from "vitest";
import { angularDifference, classifyWind } from "./wind";

describe("angularDifference", () => {
  it("calcola la distanza minima anche attraversando 0/360", () => {
    expect(angularDifference(10, 350)).toBeCloseTo(20, 10);
    expect(angularDifference(350, 10)).toBeCloseTo(20, 10);
    expect(angularDifference(0, 180)).toBe(180);
    expect(angularDifference(90, 90)).toBe(0);
  });
});

describe("classifyWind", () => {
  it("onshore quando il vento spira dalla stessa direzione del bearing (0-40°)", () => {
    // Platamona: bearing 020°
    expect(classifyWind(20, 20).classification).toBe("onshore");
    expect(classifyWind(55, 20).classification).toBe("onshore"); // 35° di diff
  });

  it("cross-shore tra 40 e 140°", () => {
    expect(classifyWind(70, 20).classification).toBe("cross-shore"); // 50°
    expect(classifyWind(150, 20).classification).toBe("cross-shore"); // 130°
  });

  it("offshore tra 140 e 180°", () => {
    expect(classifyWind(200, 20).classification).toBe("offshore"); // 180°
    expect(classifyWind(165, 20).classification).toBe("offshore"); // 145°
  });
});
