import { describe, expect, it } from "vitest";
import { formatCountdown, nextUpdateAt } from "./nextUpdate";

describe("nextUpdateAt", () => {
  it("prima di mezzogiorno UTC → mezzogiorno oggi", () => {
    expect(nextUpdateAt(new Date("2026-09-17T05:00:00Z")).toISOString()).toBe(
      "2026-09-17T12:00:00.000Z",
    );
  });

  it("dopo mezzogiorno UTC → mezzanotte domani", () => {
    expect(nextUpdateAt(new Date("2026-09-17T18:00:00Z")).toISOString()).toBe(
      "2026-09-18T00:00:00.000Z",
    );
  });

  it("esattamente a mezzanotte → mezzogiorno dello stesso giorno", () => {
    expect(nextUpdateAt(new Date("2026-09-17T00:00:00Z")).toISOString()).toBe(
      "2026-09-17T12:00:00.000Z",
    );
  });

  it("esattamente a mezzogiorno → mezzanotte del giorno dopo", () => {
    expect(nextUpdateAt(new Date("2026-09-17T12:00:00Z")).toISOString()).toBe(
      "2026-09-18T00:00:00.000Z",
    );
  });
});

describe("formatCountdown", () => {
  const now = new Date("2026-09-17T09:47:00Z");

  it("formatta ore e minuti", () => {
    expect(formatCountdown(new Date("2026-09-17T12:00:00Z"), now)).toBe("2h 13min");
  });

  it("solo minuti sotto l'ora", () => {
    expect(formatCountdown(new Date("2026-09-17T10:05:00Z"), now)).toBe("18min");
  });

  it("non va mai sotto zero", () => {
    expect(formatCountdown(new Date("2026-09-17T09:00:00Z"), now)).toBe("meno di 1min");
  });
});
