import { describe, expect, it } from "vitest";
import { diffAlertWindows, type SentWindow } from "./diff";
import type { AlertWindow } from "./windows";

const NOW = Date.parse("2026-12-04T08:15:00Z");
const at = (iso: string) => Date.parse(`${iso}:00:00Z`);
const win = (from: string, to: string, color: "verde" | "giallo" = "verde"): AlertWindow => ({
  startMs: at(from),
  endMs: at(to),
  color,
  best: { principiante: color, praticante: color },
});
const sent = (id: number, from: string, to: string, color: "verde" | "giallo" = "verde"): SentWindow => ({
  id,
  startMs: at(from),
  endMs: at(to),
  color,
});
/** Ore con i dati di entrambi i livelli, da `from` (compresa) a `to` (esclusa). */
const known = (from: string, to: string) => {
  const hours = new Set<number>();
  for (let h = at(from); h < at(to); h += 3_600_000) hours.add(h);
  return hours;
};
const ALL_KNOWN = known("2026-12-04T08", "2026-12-07T08");

describe("diffAlertWindows", () => {
  it("finestra nuova: avviso e registro", () => {
    const w = win("2026-12-05T09", "2026-12-05T12");
    const d = diffAlertWindows({ current: [w], sent: [], knownHours: ALL_KNOWN, nowMs: NOW });
    expect(d.events).toEqual([{ kind: "new", window: w }]);
    expect(d.inserts).toEqual([w]);
    expect(d.updates).toEqual([]);
    expect(d.closes).toEqual([]);
  });

  it("la stessa finestra spostata di un'ora: nessun avviso, registro riallineato", () => {
    const w = win("2026-12-05T10", "2026-12-05T13");
    const d = diffAlertWindows({ current: [w], sent: [sent(7, "2026-12-05T09", "2026-12-05T12")], knownHours: ALL_KNOWN, nowMs: NOW });
    expect(d.events).toEqual([]);
    expect(d.updates).toEqual([{ id: 7, window: w, color: "verde" }]);
  });

  it("la stessa finestra identica: niente da fare", () => {
    const d = diffAlertWindows({
      current: [win("2026-12-05T09", "2026-12-05T12")],
      sent: [sent(7, "2026-12-05T09", "2026-12-05T12")],
      knownHours: ALL_KNOWN,
      nowMs: NOW,
    });
    expect(d).toEqual({ events: [], inserts: [], updates: [], closes: [] });
  });

  it("era gialla, ora ha del verde: 'ora è verde'", () => {
    const w = win("2026-12-05T09", "2026-12-05T12", "verde");
    const d = diffAlertWindows({
      current: [w],
      sent: [sent(7, "2026-12-05T09", "2026-12-05T12", "giallo")],
      knownHours: ALL_KNOWN,
      nowMs: NOW,
    });
    expect(d.events).toEqual([{ kind: "upgrade", window: w }]);
    expect(d.updates[0].color).toBe("verde");
  });

  it("era verde, ora solo gialla: nessun avviso, e il registro resta verde (niente secondo 'ora è verde')", () => {
    const d = diffAlertWindows({
      current: [win("2026-12-05T09", "2026-12-05T12", "giallo")],
      sent: [sent(7, "2026-12-05T09", "2026-12-05T12", "verde")],
      knownHours: ALL_KNOWN,
      nowMs: NOW,
    });
    expect(d.events).toEqual([]);
    expect(d.updates).toEqual([]); // stesse ore, colore del registro ancora verde
  });

  it("sparita con i dati completi: annullata", () => {
    const s = sent(7, "2026-12-05T09", "2026-12-05T12");
    const d = diffAlertWindows({ current: [], sent: [s], knownHours: ALL_KNOWN, nowMs: NOW });
    expect(d.events).toEqual([{ kind: "cancel", window: s }]);
    expect(d.closes).toEqual([7]);
  });

  it("sparita per un buco nei dati: nessun annullamento, resta nel registro", () => {
    const hole = new Set(ALL_KNOWN);
    hole.delete(at("2026-12-05T10"));
    const d = diffAlertWindows({ current: [], sent: [sent(7, "2026-12-05T09", "2026-12-05T12")], knownHours: hole, nowMs: NOW });
    expect(d.events).toEqual([]);
    expect(d.closes).toEqual([]);
  });

  it("già iniziata: contano solo le ore che restano", () => {
    // finestra 07–10, adesso sono le 08:15: servono i dati delle 08 e delle 09, non delle 07
    const d = diffAlertWindows({
      current: [],
      sent: [sent(7, "2026-12-04T07", "2026-12-04T10")],
      knownHours: known("2026-12-04T08", "2026-12-04T10"),
      nowMs: NOW,
    });
    expect(d.events.map((e) => e.kind)).toEqual(["cancel"]);
  });

  it("già finita: ignorata", () => {
    const d = diffAlertWindows({ current: [], sent: [sent(7, "2026-12-04T05", "2026-12-04T08")], knownHours: ALL_KNOWN, nowMs: NOW });
    expect(d).toEqual({ events: [], inserts: [], updates: [], closes: [] });
  });

  it("due finestre segnalate ora unite in una: si tiene la prima, l'altra si chiude senza avviso", () => {
    const w = win("2026-12-05T09", "2026-12-05T15");
    const d = diffAlertWindows({
      current: [w],
      sent: [sent(7, "2026-12-05T09", "2026-12-05T11"), sent(8, "2026-12-05T13", "2026-12-05T15")],
      knownHours: ALL_KNOWN,
      nowMs: NOW,
    });
    expect(d.events).toEqual([]);
    expect(d.updates).toEqual([{ id: 7, window: w, color: "verde" }]);
    expect(d.closes).toEqual([8]);
  });

  it("più novità nello stesso giro: in ordine di tempo", () => {
    const later = win("2026-12-06T09", "2026-12-06T12");
    const s = sent(7, "2026-12-05T09", "2026-12-05T12");
    const d = diffAlertWindows({ current: [later], sent: [s], knownHours: ALL_KNOWN, nowMs: NOW });
    expect(d.events.map((e) => e.kind)).toEqual(["cancel", "new"]);
  });
});
