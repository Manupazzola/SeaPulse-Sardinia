import { describe, expect, it } from "vitest";
import { sunTimesForDay } from "@/lib/engine/sunTimes";
import {
  nextOverride,
  readOverride,
  SUN_THEME_MARGIN_MIN,
  SUN_THEME_POINT,
  SUN_THEME_SCRIPT,
  sunThemeAt,
  sunThemeNow,
  THEME_STORAGE_KEY,
} from "./sunTheme";

const { lat, lon } = SUN_THEME_POINT;
const MIN = 60_000;
const at = (iso: string) => Date.parse(iso);

describe("sunThemeAt: stesso sole di sunTimes.ts", () => {
  it("alba e tramonto entro 1 minuto dal motore, ogni giorno del 2026", () => {
    for (let d = 0; d < 365; d++) {
      const date = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
      const ref = sunTimesForDay(lat, lon, date);
      const rise = Date.parse(`${ref.sunrise}:00Z`);
      const set = Date.parse(`${ref.sunset}:00Z`);
      // a mezzanotte UTC è buio: il cambio successivo è alba + margine
      const night = sunThemeAt(Date.parse(`${date}T00:00:00Z`), lat, lon, 0);
      expect(night.theme).toBe("dark");
      expect(Math.abs(night.untilMs - rise)).toBeLessThanOrEqual(MIN);
      // a mezzogiorno è chiaro fino al tramonto
      const noon = sunThemeAt(Date.parse(`${date}T12:00:00Z`), lat, lon, 0);
      expect(noon.theme).toBe("light");
      expect(Math.abs(noon.untilMs - set)).toBeLessThanOrEqual(MIN);
    }
  });

  it("è autosufficiente: copiata come testo funziona uguale (è ciò che fa lo script)", () => {
    const copy = new Function(`return (${sunThemeAt.toString()})`)() as typeof sunThemeAt;
    const now = at("2026-11-09T16:00:00Z");
    expect(copy(now, lat, lon, 30)).toEqual(sunThemeAt(now, lat, lon, 30));
  });
});

describe("sunThemeNow: oggi 9 novembre 2026 in Sardegna", () => {
  // alba ~06:00 UTC (07:00 italiane), tramonto ~16:05 UTC (17:05 italiane)
  it("prima dell'alba è scuro, fino a 30 minuti dopo l'alba", () => {
    const s = sunThemeNow(at("2026-11-09T05:30:00Z"));
    expect(s.theme).toBe("dark");
    expect(new Date(s.untilMs).toISOString().slice(11, 13)).toBe("06");
  });
  it("a metà giornata è chiaro, fino a 30 minuti prima del tramonto", () => {
    const s = sunThemeNow(at("2026-11-09T11:00:00Z"));
    expect(s.theme).toBe("light");
    expect(s.untilMs).toBeLessThan(at("2026-11-09T16:00:00Z"));
  });
  it("dopo il cambio della sera resta scuro fino alla mattina dopo", () => {
    const s = sunThemeNow(at("2026-11-09T20:00:00Z"));
    expect(s.theme).toBe("dark");
    expect(new Date(s.untilMs).toISOString().slice(0, 10)).toBe("2026-11-10");
  });
  it("i bordi sono esatti: un istante prima e uno dopo il cambio", () => {
    const evening = sunThemeNow(at("2026-11-09T11:00:00Z")).untilMs;
    expect(sunThemeNow(evening - 1).theme).toBe("light");
    expect(sunThemeNow(evening).theme).toBe("dark");
    expect(SUN_THEME_MARGIN_MIN).toBeGreaterThan(0);
  });
});

describe("scelta manuale: vale fino al prossimo cambio del sole", () => {
  const noon = at("2026-11-09T11:00:00Z");

  it("di giorno il bottone forza lo scuro fino a quando il sole lo porterebbe comunque", () => {
    const o = nextOverride(null, noon);
    expect(o).toEqual({ theme: "dark", until: sunThemeNow(noon).untilMs });
    // alla scadenza l'automatico è già scuro: nessuno scatto visibile
    expect(sunThemeNow(o!.until).theme).toBe(o!.theme);
  });

  it("ripremuto mentre è forzato, torna all'automatico", () => {
    const raw = JSON.stringify(nextOverride(null, noon));
    expect(nextOverride(raw, noon + 5 * MIN)).toBeNull();
  });

  it("scaduta, vecchio formato o valore rovinato: vale l'automatico", () => {
    const raw = JSON.stringify(nextOverride(null, noon));
    const until = JSON.parse(raw).until as number;
    expect(readOverride(raw, until)).toBeNull();
    expect(readOverride("dark", noon)).toBeNull();
    expect(readOverride("light", noon)).toBeNull();
    expect(readOverride("{rotto", noon)).toBeNull();
    expect(readOverride(JSON.stringify({ theme: "blu", until: noon + MIN }), noon)).toBeNull();
    // con una scelta scaduta il bottone ricomincia da capo
    expect(nextOverride(raw, until + 1)).not.toBeNull();
  });
});

/** Esegue lo script vero di <head> con un documento finto. */
function runScript(nowMs: number, stored: string | null) {
  const attrs: Record<string, string> = {};
  const metas = [{ content: "", setAttribute: (_: string, v: string) => (metas[0].content = v) }];
  const listeners: Record<string, () => void> = {};
  const doc = {
    hidden: false,
    documentElement: {
      getAttribute: (k: string) => attrs[k] ?? null,
      setAttribute: (k: string, v: string) => (attrs[k] = v),
    },
    querySelectorAll: () => metas,
    addEventListener: (k: string, f: () => void) => (listeners[`doc:${k}`] = f),
  };
  const win = { addEventListener: (k: string, f: () => void) => (listeners[`win:${k}`] = f) };
  const store = { [THEME_STORAGE_KEY]: stored } as Record<string, string | null>;
  const storage = { getItem: (k: string) => store[k] ?? null };
  const FakeDate = { now: () => nowMs };
  const timers: (() => void)[] = [];
  new Function("document", "window", "localStorage", "Date", "setInterval", SUN_THEME_SCRIPT)(
    doc,
    win,
    storage,
    FakeDate,
    (f: () => void) => timers.push(f),
  );
  return { theme: attrs["data-theme"], meta: metas[0].content, listeners, timers, store };
}

describe("SUN_THEME_SCRIPT (lo script vero di <head>)", () => {
  const noon = at("2026-11-09T11:00:00Z");
  const night = at("2026-11-09T20:00:00Z");

  it("applica il tema del sole e il colore della barra di stato", () => {
    expect(runScript(noon, null)).toMatchObject({ theme: "light", meta: "#f2f6f8" });
    expect(runScript(night, null)).toMatchObject({ theme: "dark", meta: "#08161c" });
  });

  it("rispetta la scelta manuale finché vale, e la ignora scaduta o nel vecchio formato", () => {
    const o = JSON.stringify(nextOverride(null, noon));
    expect(runScript(noon, o).theme).toBe("dark");
    expect(runScript(JSON.parse(o).until - 1, o).theme).toBe("dark");
    expect(runScript(noon, "dark").theme).toBe("light");
  });

  it("si ricontrolla ogni minuto, al ritorno in primo piano e quando il bottone avvisa", () => {
    const r = runScript(noon, null);
    expect(r.timers).toHaveLength(1);
    expect(Object.keys(r.listeners).sort()).toEqual(["doc:DOMContentLoaded", "doc:visibilitychange", "win:seapulse:theme"]);
  });
});
