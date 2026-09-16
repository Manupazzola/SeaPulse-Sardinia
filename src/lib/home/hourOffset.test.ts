import { describe, expect, it } from "vitest";
import { currentHourStart, hourOffsetToDate, hourOffsetToTimestamp, formatHourLabel } from "./hourOffset";

const NOW = new Date("2026-09-16T14:35:00Z");

describe("currentHourStart", () => {
  it("arrotonda all'inizio dell'ora corrente UTC", () => {
    expect(currentHourStart(NOW).toISOString()).toBe("2026-09-16T14:00:00.000Z");
  });
});

describe("hourOffsetToDate", () => {
  it("offset 0 è l'inizio dell'ora corrente", () => {
    expect(hourOffsetToDate(0, NOW).toISOString()).toBe("2026-09-16T14:00:00.000Z");
  });

  it("aggiunge ore, attraversando anche il cambio giorno", () => {
    expect(hourOffsetToDate(10, NOW).toISOString()).toBe("2026-09-17T00:00:00.000Z");
    expect(hourOffsetToDate(72, NOW).toISOString()).toBe("2026-09-19T14:00:00.000Z");
  });
});

describe("hourOffsetToTimestamp", () => {
  it("ritorna una stringa ISO", () => {
    expect(hourOffsetToTimestamp(0, NOW)).toBe("2026-09-16T14:00:00.000Z");
  });
});

describe("formatHourLabel", () => {
  it("usa 'Oggi' per lo stesso giorno UTC", () => {
    expect(formatHourLabel(0, NOW)).toBe("Oggi 14:00");
    expect(formatHourLabel(9, NOW)).toBe("Oggi 23:00");
  });

  it("usa il giorno della settimana quando cambia data", () => {
    expect(formatHourLabel(10, NOW)).not.toContain("Oggi");
  });
});
