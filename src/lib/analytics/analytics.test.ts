import { describe, expect, it } from "vitest";
import { dayIndexFromNow } from "./analytics";

describe("dayIndexFromNow", () => {
  // 10:30 UTC = 12:30 ora italiana (estate)
  const now = new Date("2026-07-10T10:30:00Z");

  it("0 nello stesso giorno italiano", () => {
    expect(dayIndexFromNow(0, now)).toBe(0);
    expect(dayIndexFromNow(11, now)).toBe(0); // 23:00 italiane
  });

  it("scatta a mezzanotte italiana, non a quella UTC", () => {
    expect(dayIndexFromNow(12, now)).toBe(1); // 00:30 italiane dell'11
  });

  it("7 giorni avanti", () => {
    expect(dayIndexFromNow(168, now)).toBe(7);
  });

  it("regge il cambio d'ora legale", () => {
    const beforeDst = new Date("2026-03-28T12:00:00Z"); // l'ora legale parte il 29/03
    expect(dayIndexFromNow(24, beforeDst)).toBe(1);
    expect(dayIndexFromNow(48, beforeDst)).toBe(2);
  });
});
