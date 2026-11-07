import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RAIN_STOPS, WIND_STOPS } from "./weatherGrid";
import { WAVE_BANDS } from "./waveLayer";

/**
 * Regola del CLAUDE.md: colore del semaforo = rischio; le scale della mappa
 * sono intensità e non devono sembrare un giudizio di rischio. Qui la si
 * misura: ogni colore di vento, onde e pioggia deve stare lontano dai tre
 * colori del semaforo, anche per chi ha deuteranopia o protanopia (le forme
 * più comuni di daltonismo). Distanza = ΔE in OKLab × 100; sotto ~12 due
 * colori si confondono facilmente.
 */
const MIN_DISTANCE = 12;

/** I colori del semaforo letti da globals.css: se cambiano lì, il test li segue. */
function riskColors(): [string, RGB][] {
  const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  return ["green", "amber", "red"].map((name) => {
    const m = css.match(new RegExp(`--color-risk-${name}:\\s*#([0-9a-fA-F]{6})`));
    if (!m) throw new Error(`--color-risk-${name} non trovato in globals.css`);
    const n = parseInt(m[1], 16);
    return [name, [(n >> 16) & 255, (n >> 8) & 255, n & 255]];
  });
}

type RGB = [number, number, number];
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

// Machado, Oliveira, Fernandes 2009, severità piena.
const CVD: Record<string, number[][] | null> = {
  normale: null,
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
};

function seen(rgb: RGB, m: number[][] | null): number[] {
  const c = rgb.map((v) => lin(v / 255));
  if (!m) return c;
  return m.map((r) => Math.min(1, Math.max(0, r[0] * c[0] + r[1] * c[1] + r[2] * c[2])));
}

function oklab([r, g, b]: number[]): number[] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function distance(a: RGB, b: RGB, m: number[][] | null): number {
  // `seen` restituisce RGB lineare, che è proprio l'ingresso di OKLab.
  const [p, q] = [oklab(seen(a, m)), oklab(seen(b, m))];
  return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

const SCALES: Record<string, RGB[]> = {
  vento: WIND_STOPS.map(([, rgb]) => rgb),
  onde: WAVE_BANDS.map(([, rgb]) => rgb),
  pioggia: RAIN_STOPS.map(([, rgb]) => rgb),
};

describe("scale della mappa ≠ semaforo del rischio", () => {
  const risk = riskColors();
  for (const [scale, colors] of Object.entries(SCALES)) {
    it(`${scale}: ogni fascia lontana da verde, giallo e rosso`, () => {
      for (const c of colors) {
        for (const [name, r] of risk) {
          for (const [vision, m] of Object.entries(CVD)) {
            const d = distance(c, r, m);
            expect(d, `${scale} rgb(${c}) vs ${name} in visione ${vision}: ΔE ${d.toFixed(1)}`).toBeGreaterThanOrEqual(
              MIN_DISTANCE,
            );
          }
        }
      }
    });
  }

  // Vento (gradini di una sfumatura, ogni 5 kt) e onde (fasce): due gradini
  // vicini devono restare distinguibili. Pioggia esclusa: 3 → 8 mm/h passa
  // da blu a viola, che per un deuteranope quasi coincidono (noto, non
  // toccato nel design S1).
  it("vento e onde: i gradini vicini si distinguono tra loro", () => {
    for (const scale of ["vento", "onde"]) {
      const colors = SCALES[scale];
      for (let i = 1; i < colors.length; i++) {
        for (const [vision, m] of Object.entries(CVD)) {
          const d = distance(colors[i], colors[i - 1], m);
          expect(d, `${scale} fasce ${i - 1}→${i} in visione ${vision}: ΔE ${d.toFixed(1)}`).toBeGreaterThanOrEqual(5);
        }
      }
    }
  });
});
