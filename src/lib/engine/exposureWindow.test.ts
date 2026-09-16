import { describe, expect, it } from "vitest";
import { isWithinSwellWindow } from "./exposureWindow";

describe("isWithinSwellWindow", () => {
  it("finestra semplice senza wrap (es. La Marinedda NW-W ~ 280-315)", () => {
    expect(isWithinSwellWindow(300, 280, 315, false)).toBe(true);
    expect(isWithinSwellWindow(270, 280, 315, false)).toBe(false);
    expect(isWithinSwellWindow(320, 280, 315, false)).toBe(false);
  });

  it("finestra che attraversa 0/360 (es. Platamona N-NE ~ 340-045)", () => {
    expect(isWithinSwellWindow(350, 340, 45, true)).toBe(true);
    expect(isWithinSwellWindow(10, 340, 45, true)).toBe(true);
    expect(isWithinSwellWindow(180, 340, 45, true)).toBe(false);
  });

  it("include i bordi della finestra", () => {
    expect(isWithinSwellWindow(280, 280, 315, false)).toBe(true);
    expect(isWithinSwellWindow(315, 280, 315, false)).toBe(true);
  });
});
