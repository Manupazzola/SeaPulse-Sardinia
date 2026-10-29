import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isWithinSwellWindow } from "./exposureWindow";

describe("finestre di esposizione in supabase/seed.sql", () => {
  // Un `wraps` sbagliato non dà errori: con wraps=true e min < max la finestra
  // copre quasi tutto il cerchio, con wraps=false e min > max non copre nulla.
  const sql = readFileSync(join(process.cwd(), "supabase/seed.sql"), "utf8");
  const spotsBlock = /insert into spots[\s\S]*?on conflict/.exec(sql)?.[0] ?? "";
  const slugs = [...spotsBlock.matchAll(/^\s*'([a-z0-9-]+)', '[^']*', [\d.]+, [\d.]+, [\d.]+,$/gm)].map((m) => m[1]);
  const windows = [...spotsBlock.matchAll(/^\s*'[^']*', ([\d.]+), ([\d.]+), (true|false),/gm)].map((m) => ({
    min: Number(m[1]),
    max: Number(m[2]),
    wraps: m[3] === "true",
  }));

  it("legge una finestra per ogni spot", () => {
    expect(slugs.length).toBeGreaterThan(0);
    expect(windows).toHaveLength(slugs.length);
  });

  it("wraps = true solo se la finestra attraversa lo 0 (min > max), gradi in [0, 360], mai un grado solo", () => {
    slugs.forEach((slug, i) => {
      const { min, max, wraps } = windows[i];
      expect({ slug, wraps }).toEqual({ slug, wraps: min > max });
      expect(min >= 0 && min <= 360 && max >= 0 && max <= 360, slug).toBe(true);
      expect(min, slug).not.toBe(max);
    });
  });
});

describe("isWithinSwellWindow", () => {
  it("finestra semplice senza wrap (es. La Marinedda NW-W ~ 280-315)", () => {
    expect(isWithinSwellWindow(300, 280, 315, false)).toBe(true);
    expect(isWithinSwellWindow(270, 280, 315, false)).toBe(false);
    expect(isWithinSwellWindow(320, 280, 315, false)).toBe(false);
  });

  it("finestra che attraversa 0/360 (es. Platamona N-NE ~ 340-045)", () => {
    expect(isWithinSwellWindow(350, 340, 45, true)).toBe(true);
    expect(isWithinSwellWindow(10, 340, 45, true)).toBe(true);
    expect(isWithinSwellWindow(180, 340, 45, true)).toBe(false);
  });

  it("Platamona Torretta 337,5° → 0° (seed): bordi, 360 e ingressi fuori [0, 360)", () => {
    const torretta = (deg: number) => isWithinSwellWindow(deg, 337.5, 0, true);
    expect(torretta(337.5)).toBe(true);
    expect(torretta(337.4)).toBe(false);
    expect(torretta(359.9)).toBe(true);
    expect(torretta(360)).toBe(true); // 359,6° arrotondato
    expect(torretta(0)).toBe(true);
    expect(torretta(0.5)).toBe(false);
    expect(torretta(-10)).toBe(true); // = 350°
    expect(torretta(720)).toBe(true); // = 0°
    expect(torretta(20)).toBe(false);
  });

  it("finestra senza wrap che finisce a 360: 360 vale come 0", () => {
    // il valore normalizzato di 360 è 0, fuori da 315–360: le finestre del seed
    // a cavallo del nord usano wraps=true (v. test di coerenza del seed)
    expect(isWithinSwellWindow(360, 315, 360, false)).toBe(false);
    expect(isWithinSwellWindow(360, 315, 0, true)).toBe(true);
  });

  it("include i bordi della finestra", () => {
    expect(isWithinSwellWindow(280, 280, 315, false)).toBe(true);
    expect(isWithinSwellWindow(315, 280, 315, false)).toBe(true);
  });
});
