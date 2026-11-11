import { describe, expect, it } from "vitest";
import {
  currentHourStart,
  dayStartOffsets,
  daySegments,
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
  // NOW = 14:35 UTC = 16:35 in Italia (ora legale, UTC+2)
  it("mostra l'ora italiana, non UTC", () => {
    expect(formatHourLabel(0, NOW)).toBe("Oggi 16:00");
    expect(formatHourLabel(7, NOW)).toBe("Oggi 23:00");
  });

  it("il giorno cambia a mezzanotte italiana, non a mezzanotte UTC", () => {
    // +8h = 22:00 UTC del 16 = 00:00 del 17 in Italia → già giovedì
    expect(formatHourLabel(8, NOW)).toBe("gio 00:00");
    // alle 00:30 italiane del 17 (22:30 UTC del 16) "oggi" è il 17
    expect(formatHourLabel(0, new Date("2026-09-16T22:30:00Z"))).toBe("Oggi 00:00");
  });

  it("giorno e orario separati per i separatori di giornata", () => {
    expect(formatDayLabel(0, NOW)).toBe("Oggi");
    expect(formatDayLabel(8, NOW)).toBe("gio 17");
    expect(formatTimeLabel(0, NOW)).toBe("16:00");
    expect(formatTimeLabel(8, NOW)).toBe("00:00");
  });

  it("d'inverno l'Italia è UTC+1", () => {
    expect(formatTimeLabel(0, new Date("2026-12-10T14:35:00Z"))).toBe("15:00");
  });
});

describe("dayStartOffsets", () => {
  it("una tacca a ogni mezzanotte italiana entro il limite", () => {
    // 21:40 UTC = 23:40 in Italia → prima mezzanotte fra 1 ora, poi ogni 24
    expect(dayStartOffsets(168, new Date("2026-09-27T21:40:00Z"))).toEqual([1, 25, 49, 73, 97, 121, 145]);
  });

  it("al cambio dell'ora legale il giorno dura 25 ore", () => {
    // 25 ottobre 2026: si torna all'ora solare, la domenica ha 25 ore
    expect(dayStartOffsets(30, new Date("2026-10-24T20:10:00Z"))).toEqual([2, 27]);
  });
});

describe("daySegments", () => {
  it("un segmento per giorno italiano, il primo 'Oggi', l'ultimo chiuso al limite", () => {
    // 14:35 UTC = 16:35 in Italia: oggi finisce fra 8 ore
    const segs = daySegments(168, NOW);
    expect(segs[0]).toEqual({ start: 0, end: 8, label: "Oggi", short: "Oggi" });
    expect(segs[1].short).toBe("gio");
    expect(segs[1].start).toBe(8);
    expect(segs[1].end).toBe(32);
    expect(segs[1].label).toBe("gio 17"); // 17/09/2026 è un giovedì
    expect(segs.at(-1)!.end).toBe(168);
    expect(segs.map((s) => s.end - s.start).reduce((a, b) => a + b)).toBe(168);
  });

  it("un pezzo di giorno troppo corto resta senza etichetta", () => {
    // 23:40 in Italia: di oggi resta 1 ora
    const segs = daySegments(168, new Date("2026-09-27T21:40:00Z"));
    expect(segs[0]).toEqual({ start: 0, end: 1, label: "", short: "" });
    expect(segs[1].label).toBe("lun 28");
  });
});
