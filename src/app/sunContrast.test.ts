import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Design S3 — leggibilità al sole. Al sole pieno lo schermo perde contrasto
 * (riflesso, luminosità che non basta), quindi il minimo AA (4,5:1 per il
 * testo) è il pavimento, non l'obiettivo. Qui lo si misura sui token veri di
 * `globals.css`, nei due temi: se qualcuno cambia un colore e scende sotto,
 * il test si ferma.
 */
const SRC = join(__dirname, "..");
const css = readFileSync(join(__dirname, "globals.css"), "utf8");

const TEXT_MIN = 4.5;

type Theme = Record<string, string>;

/** Variabili `--sp-*` con valore esadecimale dentro il primo blocco che segue `selector`. */
function tokens(selector: string): Theme {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`${selector} non trovato in globals.css`);
  const open = css.indexOf("{", start);
  const block = css.slice(open + 1, css.indexOf("}", open));
  const out: Theme = {};
  for (const m of block.matchAll(/--sp-([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2];
  return out;
}

function fixed(name: string): string {
  const m = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`--color-${name} non trovato`);
  return m[1];
}

type RGB = [number, number, number];
const rgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]: RGB) => 0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255);
/** Rapporto di contrasto WCAG 2. */
function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
/** `top` al `alpha` sopra `under` (come `bg-risk-red/15`). */
const over = (top: RGB, alpha: number, under: RGB): RGB =>
  top.map((c, i) => alpha * c + (1 - alpha) * under[i]) as RGB;

const LIGHT = tokens(":root {");
const DARK = tokens(':root[data-theme="dark"]');
const DARK_SYSTEM = tokens(':root:not([data-theme="light"])');
const THEMES: [string, Theme][] = [
  ["chiaro", LIGHT],
  ["scuro", DARK],
];

const SURFACES = ["surface", "panel", "card", "card-2"];
/** Token usati come testo per l'utente. */
const TEXTS = ["ink", "ink-2", "ink-3", "accent", "accent-soft", "risk-red-ink", "risk-amber-ink"];

describe("leggibilità al sole: testo sui fondi", () => {
  for (const [name, theme] of THEMES) {
    for (const text of TEXTS) {
      for (const surface of SURFACES) {
        it(`${name}: ${text} su ${surface} ≥ ${TEXT_MIN}:1`, () => {
          expect(theme[text], `--sp-${text} manca nel tema ${name}`).toBeDefined();
          expect(contrast(rgb(theme[text]), rgb(theme[surface]))).toBeGreaterThanOrEqual(TEXT_MIN);
        });
      }
    }

    it(`${name}: testo dei bottoni pieni (on-accent su accent) ≥ ${TEXT_MIN}:1`, () => {
      expect(contrast(rgb(theme["on-accent"]), rgb(theme.accent))).toBeGreaterThanOrEqual(TEXT_MIN);
    });

    // Chip "periodo troppo corto" (bg-risk-red/15) e riquadro d'avviso (bg-risk-amber/10):
    // il testo e l'icona stanno sopra la tinta, non sul fondo pulito.
    for (const [ink, tint, alpha] of [
      ["risk-red-ink", "risk-red", 0.15],
      ["risk-amber-ink", "risk-amber", 0.1],
    ] as const) {
      for (const surface of SURFACES) {
        it(`${name}: ${ink} sopra ${tint}/${alpha * 100} su ${surface} ≥ ${TEXT_MIN}:1`, () => {
          const bg = over(rgb(fixed(tint)), alpha, rgb(theme[surface]));
          expect(contrast(rgb(theme[ink]), bg)).toBeGreaterThanOrEqual(TEXT_MIN);
        });
      }
    }
  }

  it("lo scuro di sistema e lo scuro scelto a mano hanno gli stessi colori", () => {
    expect(DARK_SYSTEM).toEqual(DARK);
  });

  it("simboli sopra i pallini del semaforo (on-risk) ≥ 4,5:1", () => {
    for (const risk of ["risk-green", "risk-amber", "risk-red"]) {
      expect(contrast(rgb(fixed("on-risk")), rgb(fixed(risk))), risk).toBeGreaterThanOrEqual(TEXT_MIN);
    }
  });
});

/** Tutti i .tsx sotto src/app e src/components. */
function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return tsxFiles(p);
    return p.endsWith(".tsx") ? [p] : [];
  });
}

describe("colori del semaforo come testo", () => {
  it("il testo usa le varianti -ink, mai il colore del pallino", () => {
    // `text-risk-amber` sul chiaro è 1,7:1: al sole sparisce. I pallini
    // (bg-/fill-/stroke-) restano coi colori fissi del semaforo.
    const bad = [join(SRC, "app"), join(SRC, "components")]
      .flatMap(tsxFiles)
      .flatMap((file) =>
        [...readFileSync(file, "utf8").matchAll(/\btext-risk-(green|amber|red)(?![-\w])/g)].map(
          (m) => `${file.slice(SRC.length + 1)}: ${m[0]}`,
        ),
      );
    expect(bad).toEqual([]);
  });
});
