import { describe, expect, it } from "vitest";
import { currentSlotStart, shouldRun } from "./runSlot";

const at = (iso: string) => Date.parse(iso);
const slot = (iso: string) => new Date(currentSlotStart(at(iso))).toISOString().slice(0, 16);

describe("currentSlotStart", () => {
  it("due turni al giorno, a cavallo della mezzanotte", () => {
    expect(slot("2026-12-30T08:15:00Z")).toBe("2026-12-30T08:15");
    expect(slot("2026-12-30T20:14:59Z")).toBe("2026-12-30T08:15");
    expect(slot("2026-12-30T20:15:00Z")).toBe("2026-12-30T20:15");
    expect(slot("2026-12-31T03:00:00Z")).toBe("2026-12-30T20:15");
  });
});

describe("shouldRun", () => {
  it("prima chiamata del turno: si lavora", () => {
    expect(shouldRun("2026-12-29T20:25:00Z", at("2026-12-30T08:17:00Z"))).toBe(true);
  });
  it("seconda chiamata ravvicinata dopo un giro buono: si salta", () => {
    expect(shouldRun("2026-12-30T08:25:00Z", at("2026-12-30T08:30:00Z"))).toBe(false);
    expect(shouldRun("2026-12-30T08:25:00Z", at("2026-12-30T20:10:00Z"))).toBe(false);
  });
  it("giro del turno fallito (stato fermo al turno prima): si riprova", () => {
    expect(shouldRun("2026-12-29T20:25:00Z", at("2026-12-30T09:47:00Z"))).toBe(true);
  });
  it("cron arrivato con ore di ritardo: copre il turno in corso, non quello perso", () => {
    expect(shouldRun("2026-12-30T01:24:00Z", at("2026-12-30T07:00:00Z"))).toBe(false);
  });
  it("stato assente, illeggibile o nel futuro: si lavora", () => {
    for (const s of [null, undefined, "boh", "2027-01-01T00:00:00Z"]) expect(shouldRun(s, at("2026-12-30T09:00:00Z"))).toBe(true);
  });
});
