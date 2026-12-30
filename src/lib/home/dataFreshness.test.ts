import { describe, expect, it } from "vitest";
import { STALE_AFTER_MS, bulletinLabel, dataFreshness } from "./dataFreshness";
import type { ModelStatus } from "./modelFallback";

const base: ModelStatus = {
  t0: "2026-10-21T00:00",
  degraded: [],
  runs: { icon2i: "2026102112", iconeu: "2026102112", ecmwf: "2026102100" },
  generatedAt: "2026-10-21T13:43:00Z",
};
const at = (iso: string) => Date.parse(iso);

describe("bulletinLabel", () => {
  it("usa ICON-2I e converte la corsa UTC in ora italiana (CEST = UTC+2)", () => {
    expect(bulletinLabel(base)).toBe("Bollettino ICON-2I del 21/10 alle 14:00");
  });

  it("se ICON-2I è caduta usa la fonte successiva", () => {
    expect(bulletinLabel({ runs: { icon2i: null, iconeu: "2026102100", ecmwf: "2026102100" } })).toBe("Bollettino ICON-EU del 21/10 alle 02:00");
  });

  it("null se le corse mancano o non sono leggibili", () => {
    expect(bulletinLabel({})).toBeNull();
    expect(bulletinLabel({ runs: { icon2i: null, iconeu: null, ecmwf: null } })).toBeNull();
    expect(bulletinLabel({ runs: { icon2i: "boh" } })).toBeNull();
  });
});

describe("dataFreshness", () => {
  it("dati freschi: date mostrate, nessun avviso", () => {
    const f = dataFreshness(base, at("2026-10-21T20:00:00Z"));
    expect(f.bulletin).toBe("Bollettino ICON-2I del 21/10 alle 14:00");
    expect(f.processed).toBe("Dati elaborati il 21/10 alle 15:43");
    expect(f.staleNotice).toBeNull();
  });

  it("ultimo aggiornamento dall'ora reale del giro (13:43 UTC), ore intere per difetto", () => {
    expect(dataFreshness(base, at("2026-10-21T14:20:00Z")).updatedAgo).toBe("Ultimo aggiornamento meno di un'ora fa");
    expect(dataFreshness(base, at("2026-10-21T14:43:00Z")).updatedAgo).toBe("Ultimo aggiornamento 1 ora fa");
    expect(dataFreshness(base, at("2026-10-21T20:00:00Z")).updatedAgo).toBe("Ultimo aggiornamento 6 ore fa");
    expect(dataFreshness(base, at("2026-10-21T13:00:00Z")).updatedAgo).toBe("Ultimo aggiornamento meno di un'ora fa"); // orologio indietro
    expect(dataFreshness({ ...base, generatedAt: undefined }, at("2026-10-21T20:00:00Z")).updatedAgo).toBeNull();
  });

  it("l'avviso non scatta a una distanza normale tra due giri (13,8 h: turno coperto dal secondo tentativo)", () => {
    expect(dataFreshness(base, at("2026-10-21T13:43:00Z") + 13.8 * 3_600_000).staleNotice).toBeNull();
    expect(dataFreshness(base, at("2026-10-21T13:43:00Z") + 14.1 * 3_600_000).staleNotice).toContain("Dati non aggiornati da 14 ore");
  });

  it("oltre la soglia scatta con le ore trascorse", () => {
    const n = dataFreshness(base, at("2026-10-21T13:43:00Z") + STALE_AFTER_MS + 4 * 3_600_000).staleNotice!;
    expect(n).toContain("Dati non aggiornati da 18 ore");
    expect(n).toContain("21/10 alle 15:43");
  });

  it("senza l'ora del giro nessun avviso e nessuna data inventata", () => {
    const f = dataFreshness({ t0: base.t0, degraded: [] }, at("2026-12-01T00:00:00Z"));
    expect(f).toEqual({ bulletin: null, processed: null, staleNotice: null, updatedAgo: null });
  });
});
