import { describe, expect, it } from "vitest";
import type { BestWindowSummary } from "./bestWindowSummary";
import { countWindows } from "./windowCount";

const win = (startHourOffset: number, endHourOffset: number) => ({ startHourOffset, endHourOffset }) as BestWindowSummary;

describe("countWindows", () => {
  it("finestre sovrapposte tra livelli valgono una", () => {
    const windows = { principiante: [win(6, 9)], praticante: [win(5, 10), win(30, 34)] };
    expect(countWindows(windows)).toEqual({ total: 2, onlyLevel: null });
  });

  it("finestre separate si contano tutte", () => {
    expect(countWindows({ principiante: [win(5, 8)], praticante: [win(8, 11)] }).total).toBe(2);
  });

  it("dice quando valgono per un livello solo", () => {
    expect(countWindows({ principiante: [], praticante: [win(5, 8), win(30, 33)] })).toEqual({ total: 2, onlyLevel: "praticante" });
    expect(countWindows({ principiante: [win(5, 8)], praticante: [] })).toEqual({ total: 1, onlyLevel: "principiante" });
  });

  it("nessuna finestra", () => {
    expect(countWindows({ principiante: [], praticante: [] })).toEqual({ total: 0, onlyLevel: null });
  });
});
