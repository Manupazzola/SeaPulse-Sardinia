import { describe, expect, it } from "vitest";
import type { RiskColor } from "@/lib/supabase/enums";
import { findAlertWindows, isDaylightHour, type AlertHour } from "./windows";

// Cagliari, inizio dicembre: alba ~06:29 UTC, tramonto ~16:00 UTC → ore di luce 06–15 UTC
const SPOT = { lat: 39.2, lng: 9.1 };
const NOW = Date.parse("2026-12-04T08:15:00Z"); // giro del mattino della pipeline
const at = (iso: string) => Date.parse(`${iso}:00:00Z`);
const hour = (iso: string, principiante: RiskColor | null, praticante: RiskColor | null): AlertHour => ({
  timeMs: at(iso),
  colors: { principiante, praticante },
});
const span = (w: { startMs: number; endMs: number }) => [
  new Date(w.startMs).toISOString().slice(5, 13),
  new Date(w.endMs).toISOString().slice(5, 13),
];

describe("isDaylightHour", () => {
  it("conta l'ora se il suo punto di mezzo è tra alba e tramonto", () => {
    expect(isDaylightHour(at("2026-12-05T05"), SPOT.lat, SPOT.lng)).toBe(false);
    expect(isDaylightHour(at("2026-12-05T06"), SPOT.lat, SPOT.lng)).toBe(true);
    expect(isDaylightHour(at("2026-12-05T15"), SPOT.lat, SPOT.lng)).toBe(true);
    expect(isDaylightHour(at("2026-12-05T16"), SPOT.lat, SPOT.lng)).toBe(false);
  });
});

describe("findAlertWindows", () => {
  it("almeno 2 ore di fila verdi o gialle per uno dei due livelli", () => {
    const windows = findAlertWindows(
      [hour("2026-12-05T09", "verde", "verde"), hour("2026-12-05T10", "verde", "giallo"), hour("2026-12-05T11", "giallo", "giallo")],
      SPOT,
      NOW,
    );
    expect(windows).toHaveLength(1);
    expect(span(windows[0])).toEqual(["12-05T09", "12-05T12"]);
    expect(windows[0].color).toBe("verde");
    expect(windows[0].best).toEqual({ principiante: "verde", praticante: "verde" });
  });

  it("un'ora sola non basta", () => {
    expect(findAlertWindows([hour("2026-12-05T09", "verde", "verde")], SPOT, NOW)).toEqual([]);
  });

  it("basta uno dei due livelli: rosso Beginner e giallo Surfer è una finestra gialla", () => {
    const [w] = findAlertWindows([hour("2026-12-05T09", "rosso", "giallo"), hour("2026-12-05T10", "rosso", "giallo")], SPOT, NOW);
    expect(w.color).toBe("giallo");
    expect(w.best).toEqual({ principiante: "rosso", praticante: "giallo" });
  });

  it("rosso per entrambi, buio o ora mancante interrompono la finestra", () => {
    const windows = findAlertWindows(
      [
        hour("2026-12-05T08", "verde", "verde"),
        hour("2026-12-05T09", "verde", "verde"),
        hour("2026-12-05T10", "rosso", "rosso"),
        hour("2026-12-05T11", "verde", "verde"),
        hour("2026-12-05T12", "verde", "verde"),
        // 13 mancante
        hour("2026-12-05T14", "verde", "verde"),
        hour("2026-12-05T15", "verde", "verde"),
        hour("2026-12-05T16", "verde", "verde"), // buio
        hour("2026-12-05T17", "verde", "verde"), // buio
      ],
      SPOT,
      NOW,
    );
    expect(windows.map(span)).toEqual([
      ["12-05T08", "12-05T10"],
      ["12-05T11", "12-05T13"],
      ["12-05T14", "12-05T16"],
    ]);
  });

  it("un livello senza dati non conta, l'altro sì", () => {
    const [w] = findAlertWindows([hour("2026-12-05T09", null, "verde"), hour("2026-12-05T10", null, "verde")], SPOT, NOW);
    expect(w.best).toEqual({ principiante: null, praticante: "verde" });
  });

  it("solo dall'ora in corso ai prossimi 3 giorni", () => {
    const windows = findAlertWindows(
      [
        hour("2026-12-04T06", "verde", "verde"), // passate
        hour("2026-12-04T07", "verde", "verde"),
        hour("2026-12-04T08", "verde", "verde"), // ora in corso: conta
        hour("2026-12-04T09", "verde", "verde"),
        hour("2026-12-07T07", "verde", "verde"), // ultima ora dentro i 3 giorni
        hour("2026-12-07T08", "verde", "verde"), // fuori
        hour("2026-12-07T09", "verde", "verde"),
      ],
      SPOT,
      NOW,
    );
    expect(windows.map(span)).toEqual([["12-04T08", "12-04T10"]]);
  });

  it("ordina le ore anche se arrivano in disordine", () => {
    const windows = findAlertWindows([hour("2026-12-05T10", "giallo", null), hour("2026-12-05T09", "giallo", null)], SPOT, NOW);
    expect(windows.map(span)).toEqual([["12-05T09", "12-05T11"]]);
  });
});
