import { describe, expect, it } from "vitest";
import {
  currentHourStart,
  hourOffsetToDate,
  hourOffsetToTimestamp,
  formatHourLabel,
  formatDayLabel,
  formatTimeLabel,
} from "./hourOffset";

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

  it("preserva gli offset frazionari (es. il buffer 0,25h di bestWindow.ts)", () => {
    // setUTCHours(h+offset) troncherebbe silenziosamente lo .25 — regressione da non reintrodurre.
    expect(hourOffsetToDate(8.25, NOW).toISOString()).toBe("2026-09-16T22:15:00.000Z");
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

  it("giorno e orario separati per i separatori di giornata", () => {
    expect(formatDayLabel(0, NOW)).toBe("Oggi");
    expect(formatDayLabel(10, NOW)).toBe("gio 17");
    expect(formatTimeLabel(0, NOW)).toBe("14:00");
    expect(formatTimeLabel(10, NOW)).toBe("00:00");
  });

  it("calcola il giorno della settimana in UTC, non nel fuso locale della macchina", () => {
    // 2026-09-16 14:35Z è mercoledì; +10h → giovedì 00:00Z. Se il nome del
    // giorno fosse calcolato nel fuso locale (bug preso su una finestra reale
    // a cavallo di mezzanotte), macchine a ovest di UTC vedrebbero ancora
    // "mercoledì" per questo stesso istante.
    expect(formatHourLabel(10, NOW)).toBe("gio 00:00");
  });
});
