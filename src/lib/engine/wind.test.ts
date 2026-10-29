import { describe, expect, it } from "vitest";
import { angularDifference, classifyWind } from "./wind";

describe("angularDifference", () => {
  it("calcola la distanza minima anche attraversando 0/360", () => {
    expect(angularDifference(10, 350)).toBeCloseTo(20, 10);
    expect(angularDifference(350, 10)).toBeCloseTo(20, 10);
    expect(angularDifference(0, 180)).toBe(180);
    expect(angularDifference(90, 90)).toBe(0);
  });

  it("casi limite attorno a 360°: 360 = 0, negativi e oltre il giro, sempre in [0, 180]", () => {
    expect(angularDifference(360, 0)).toBe(0); // 359,6° arrotondato dalla pipeline
    expect(angularDifference(360, 10)).toBe(10);
    expect(angularDifference(-10, 350)).toBe(0);
    expect(angularDifference(370, 10)).toBe(0);
    expect(angularDifference(-170, 170)).toBe(20);
    expect(angularDifference(359.5, 0.5)).toBeCloseTo(1, 10);
    expect(angularDifference(720, 180)).toBe(180);
  });
});

describe("classifyWind attorno a 360°", () => {
  it("vento da 350° su costa a 10°: 20° di differenza, onshore", () => {
    expect(classifyWind(350, 10)).toEqual({ angleDiff: 20, classification: "onshore" });
    expect(classifyWind(10, 350)).toEqual({ angleDiff: 20, classification: "onshore" });
  });

  it("bordi esatti delle classi: 40° è già traverso, 140° è già offshore (anche a cavallo dello 0)", () => {
    expect(classifyWind(340, 20).classification).toBe("cross-shore"); // 40°
    expect(classifyWind(341, 20).classification).toBe("onshore"); // 39°
    expect(classifyWind(240, 20).classification).toBe("offshore"); // 140°
    expect(classifyWind(241, 20).classification).toBe("cross-shore"); // 139°
    expect(classifyWind(160, 300).classification).toBe("offshore"); // 140° attraverso lo 0
  });

  it("360 e 0 danno la stessa classe", () => {
    expect(classifyWind(360, 20)).toEqual(classifyWind(0, 20));
    expect(classifyWind(200, 360)).toEqual(classifyWind(200, 0));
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
