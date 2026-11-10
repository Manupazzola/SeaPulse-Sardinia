import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  renderFarWavePixels,
  farWaveAlpha,
  renderWavePixels,
  arrowSites,
  coastTouchTester,
  fillGaps,
  landTester,
  waveArrowFeatures,
  waveGridFromWire,
  waveGridToWire,
  wavePixel,
  type Coastline,
  type WaveGrid,
} from "./waveLayer";
import { GRID_BOUNDS, GRID_LATS, GRID_LNGS, imagePixel, SKY_BOUNDS, type Area } from "./weatherGrid";

const ROWS = GRID_LATS.length;
const COLS = GRID_LNGS.length;
const N = ROWS * COLS;

/** Griglia di prova di un'ora, con i buchi (null) riempiti dai vicini come fa la pipeline. */
function makeWaveGrid(h: (i: number) => number | null, d: (i: number) => number | null = () => 270): WaveGrid {
  const heightM = new Float32Array(N).fill(NaN);
  const dirDeg = new Float32Array(N).fill(NaN);
  for (let i = 0; i < N; i++) {
    const v = h(i);
    if (v != null) {
      heightM[i] = v;
      dirDeg[i] = d(i) ?? NaN;
    }
  }
  fillGaps(heightM, dirDeg, ROWS, COLS);
  return { lats: GRID_LATS, lngs: GRID_LNGS, times: ["2026-09-25T10"], heightM: [heightM], dirDeg: [dirDeg] };
}

describe("fillGaps", () => {
  it("riempie i buchi con i vicini, fino a non lasciare nulla di vuoto", () => {
    const h = new Float32Array(9).fill(NaN);
    const d = new Float32Array(9).fill(NaN);
    h[0] = 1;
    d[0] = 90;
    fillGaps(h, d, 3, 3);
    expect([...h].every((v) => v === 1)).toBe(true);
    expect([...d].every((v) => Math.abs(v - 90) < 1e-3)).toBe(true);
  });

  it("media la direzione sulle componenti: tra 350° e 10° dà ~0°, non 180°", () => {
    const h = new Float32Array([1, NaN, 1]);
    const d = new Float32Array([350, NaN, 10]);
    fillGaps(h, d, 1, 3);
    expect(Math.min(d[1], 360 - d[1])).toBeLessThan(1);
  });
});

describe("makeWaveGrid", () => {
  it("i punti di terra (null) vengono riempiti dal mare vicino", () => {
    const g = makeWaveGrid((i) => (i % 2 ? null : 0.8));
    expect([...g.heightM[0]].every((v) => Number.isFinite(v))).toBe(true);
  });
});

describe("wavePixel", () => {
  it("usa le 6 fasce in metri: < 0.2, < 0.7, < 1.5, < 2.5, < 3.5, oltre", () => {
    expect(wavePixel(0.1).slice(0, 3)).toEqual([210, 242, 245]);
    expect(wavePixel(0.5).slice(0, 3)).toEqual([125, 214, 226]);
    expect(wavePixel(1).slice(0, 3)).toEqual([58, 143, 214]);
    expect(wavePixel(2).slice(0, 3)).toEqual([58, 85, 196]);
    expect(wavePixel(3).slice(0, 3)).toEqual([78, 42, 158]);
    expect(wavePixel(4).slice(0, 3)).toEqual([240, 139, 216]);
  });
});

// Quadrato di "terra" al centro dell'area
const island: Coastline = { rings: [[[8.5, 39.5], [9.5, 39.5], [9.5, 40.5], [8.5, 40.5], [8.5, 39.5]]] };

describe("coastTouchTester", () => {
  it("vero se un tratto di costa entra nel raggio, anche se il centro è in mare", () => {
    const touches = coastTouchTester(island);
    expect(touches(8.45, 40, 0.1, 0.1)).toBe(true); // 0.05° dalla costa, raggio 0.1°
    expect(touches(8.3, 40, 0.1, 0.1)).toBe(false); // 0.2° dalla costa
  });
});

describe("landTester", () => {
  it("distingue terra e mare", () => {
    const isLand = landTester(island);
    expect(isLand(9, 40)).toBe(true);
    expect(isLand(8, 40)).toBe(false);
  });
});

describe("arrowSites", () => {
  const isLand = landTester(island);
  const touches = coastTouchTester(island);
  const level = { stepDeg: 0.05, minzoom: 9, maxzoom: 24 };

  it("nessuna posizione sulla terra né col simbolo che tocca la costa", () => {
    const sites = arrowSites(level, isLand, touches, [], []);
    expect(sites.length).toBeGreaterThan(0);
    // raggio del simbolo a zoom 9 ≈ 16 px ≈ 0.011° di longitudine
    for (const [lng, lat] of sites) {
      expect(isLand(lng, lat)).toBe(false);
      for (const [dx, dy] of [[0.011, 0], [-0.011, 0], [0, 0.008], [0, -0.008]]) {
        expect(isLand(lng + dx, lat + dy)).toBe(false);
      }
    }
  });

  it("non copre spot o badge (ostacoli)", () => {
    const obstacle = { lng: 8.0, lat: 40.0, halfWpx: 30, halfHpx: 11 };
    const sites = arrowSites(level, isLand, touches, [], [obstacle]);
    const p = (512 * 2 ** 9) / 360;
    for (const [lng, lat] of sites) {
      const covers =
        Math.abs((lng - obstacle.lng) * p) < 30 + 16 &&
        Math.abs(((lat - obstacle.lat) * p) / Math.cos((lat * Math.PI) / 180)) < 11 + 16;
      expect(covers).toBe(false);
    }
  });

  it("il livello 'solo vicino agli spot' resta entro la distanza chiesta", () => {
    const spot = { lng: 8.0, lat: 40.0 };
    const sites = arrowSites({ ...level, nearSpotKm: 5 }, isLand, touches, [spot], []);
    expect(sites.length).toBeGreaterThan(0);
    for (const [lng, lat] of sites) {
      const km = Math.hypot((lng - 8) * 110.57 * Math.cos((40 * Math.PI) / 180), (lat - 40) * 110.57);
      expect(km).toBeLessThanOrEqual(5);
    }
  });
});

describe("waveArrowFeatures", () => {
  it("niente simboli dove il mare è piatto (< 0.2 m)", () => {
    const g = makeWaveGrid((i) => (i % COLS < COLS / 2 ? 0.1 : 1));
    const sites = arrowSites({ stepDeg: 0.1, minzoom: 9, maxzoom: 24 }, landTester(island), coastTouchTester(island), [], []);
    const fc = waveArrowFeatures(g, 0, sites);
    expect(fc.features.length).toBeGreaterThan(0);
    for (const f of fc.features) expect(f.properties.h).toBeGreaterThanOrEqual(0.2);
  });

  it("il simbolo punta dove VA l'onda: onda da ovest (270°) → rotta 90°", () => {
    const g = makeWaveGrid(() => 1, () => 270);
    const fc = waveArrowFeatures(g, 0, [[8, 40], [9.8, 39]]);
    for (const f of fc.features) expect(f.properties.rot).toBeCloseTo(90, 3);
  });
});

describe("waveGridToWire / waveGridFromWire", () => {
  it("andata e ritorno conservano i valori (arrotondati al cm e a 5°)", () => {
    const g = makeWaveGrid((i) => 0.1234 + i / 1000, (i) => (i * 7.4) % 360);
    const back = waveGridFromWire(JSON.parse(JSON.stringify(waveGridToWire(g))));
    expect(back.times).toEqual(g.times);
    for (let i = 0; i < N; i++) {
      expect(back.heightM[0][i]).toBeCloseTo(g.heightM[0][i], 2);
      expect(Math.abs(back.dirDeg[0][i] - g.dirDeg[0][i])).toBeLessThanOrEqual(2.5);
    }
  });
});

describe("dato mancante e area larga", () => {
  it("NaN viaggia come −1 e torna NaN, senza null nel file", () => {
    const heightM = new Float32Array(N).fill(1.5);
    const dirDeg = new Float32Array(N).fill(270);
    heightM[5] = NaN;
    dirDeg[5] = NaN;
    const g: WaveGrid = { lats: GRID_LATS, lngs: GRID_LNGS, times: ["2026-09-25T10"], heightM: [heightM], dirDeg: [dirDeg] };
    const wire = waveGridToWire(g);
    expect(JSON.stringify(wire)).not.toContain("null");
    const back = waveGridFromWire(JSON.parse(JSON.stringify(wire)));
    expect(back.heightM[0][5]).toBeNaN();
    expect(back.heightM[0][6]).toBeCloseTo(1.5, 5);
  });

  it("dove il dato manca non c'è colore, simbolo né numero", () => {
    expect(wavePixel(NaN)).toEqual([0, 0, 0, 0]);
    const g = makeWaveGrid(() => 1);
    g.heightM[0].fill(NaN);
    expect(waveArrowFeatures(g, 0, [[5, 40], [9.8, 39]], 0).features).toEqual([]);
  });

  it("i numeri (soglia 0) restano anche sul mare piatto; mai fuori dall'area della griglia", () => {
    const g = makeWaveGrid(() => 0.1);
    expect(waveArrowFeatures(g, 0, [[5, 40]]).features).toHaveLength(0);
    expect(waveArrowFeatures(g, 0, [[5, 40]], 0).features).toHaveLength(1);
    expect(waveArrowFeatures(g, 0, [[-3, 40], [5, 50]], 0).features).toHaveLength(0);
  });

  it("immagine lontana: piena al largo, bucata attorno alla Sardegna dove c'è quella vicina", () => {
    const g = makeWaveGrid(() => 2);
    const far = renderFarWavePixels(g, 0);
    const near = renderWavePixels(g, 0, 220);
    const alphaAt = (img: { data: Uint8ClampedArray; width: number; height: number }, area: Area, lng: number, lat: number) => {
      const [x, y] = imagePixel(area, lng, lat, img.width, img.height);
      return img.data[(Math.floor(y) * img.width + Math.floor(x)) * 4 + 3];
    };
    const full = wavePixel(2)[3];
    expect(far.area).toEqual(GRID_BOUNDS);
    expect(alphaAt(far, far.area, 4.0, 40.0)).toBe(full); // tra Baleari e Sardegna
    expect(alphaAt(far, far.area, 13.0, 40.0)).toBe(full); // Tirreno
    expect(alphaAt(far, far.area, 9.0, 40.0)).toBe(0); // sopra la Sardegna: tocca all'immagine vicina
    expect(alphaAt(near, SKY_BOUNDS, 9.0, 40.0)).toBe(full);
    // nella fascia di passaggio le due immagini, una sopra l'altra, danno l'opacità piena
    // (mai un doppione, mai un anello più chiaro); la tolleranza è quella dei pixel:
    // le due immagini non campionano negli stessi punti
    for (const lng of [7.4, 7.6, 7.8, 10.2, 10.4]) {
      const a = alphaAt(near, SKY_BOUNDS, lng, 40.05) / 255;
      const b = alphaAt(far, far.area, lng, 40.05) / 255;
      expect(Math.abs((1 - (1 - a) * (1 - b)) * 255 - full)).toBeLessThanOrEqual(12);
    }
  });

  it("opacità della lontana: composta sopra la vicina dà sempre l'opacità piena", () => {
    for (const alpha of [56, 100, 153]) {
      expect(farWaveAlpha(alpha, 0)).toBe(alpha);
      expect(farWaveAlpha(alpha, 1)).toBe(0);
      for (const s of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const a = alpha / 255;
        const composed = 1 - (1 - a * s) * (1 - farWaveAlpha(alpha, s) / 255);
        expect(Math.abs(composed * 255 - alpha)).toBeLessThanOrEqual(0.6);
      }
    }
  });
});

describe("maschera della costa (public/coastline.json)", () => {
  const coast = JSON.parse(readFileSync(path.resolve(__dirname, "../../../public/coastline.json"), "utf8")) as Coastline;
  const isLand = landTester(coast);
  const cases: [string, number, number, boolean][] = [
    ["Sardegna interna (Nuoro)", 9.33, 40.32, true],
    ["Corsica sud (Sartène)", 9.0, 41.6, true],
    ["Corsica nord (Corte)", 9.15, 42.3, true],
    ["Maiorca", 2.95, 39.6, true],
    ["Spagna (dietro Barcellona)", 2.0, 41.6, true],
    ["Italia (Roma)", 12.5, 41.9, true],
    ["Sicilia (Enna)", 14.3, 37.6, true],
    ["Tunisia", 9.5, 36.7, true],
    ["mare di Sardegna, al largo di Alghero", 7.8, 40.5, false],
    ["tra Baleari e Sardegna", 5.5, 40.0, false],
    ["Tirreno", 12.0, 40.0, false],
    ["Golfo del Leone", 4.5, 42.6, false],
    ["Canale di Sardegna", 9.0, 37.8, false],
    ["Bocche di Bonifacio", 9.25, 41.3, false],
  ];
  it.each(cases)("%s", (_name, lng, lat, land) => {
    expect(isLand(lng, lat)).toBe(land);
  });
});
