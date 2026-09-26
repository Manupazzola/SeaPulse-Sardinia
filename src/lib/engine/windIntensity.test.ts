import { describe, expect, it } from "vitest";
import { windIntensityColor } from "./windIntensity";

describe("windIntensityColor", () => {
  it("segue le fasce: verde-chiaro<6, verde 6-12, giallo 12-20, rosso>=20", () => {
    expect(windIntensityColor(0)).toBe("verde-chiaro");
    expect(windIntensityColor(5.9)).toBe("verde-chiaro");
    expect(windIntensityColor(6)).toBe("verde");
    expect(windIntensityColor(11.9)).toBe("verde");
    expect(windIntensityColor(12)).toBe("giallo");
    expect(windIntensityColor(19.9)).toBe("giallo");
    expect(windIntensityColor(20)).toBe("rosso");
    expect(windIntensityColor(35)).toBe("rosso");
  });
});
