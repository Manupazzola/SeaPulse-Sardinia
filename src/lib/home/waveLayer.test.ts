import { describe, expect, it } from "vitest";
import {
  arrowSites,
  coastTouchTester,
  fillGaps,
  landTester,
  parseWaveGrid,
  waveArrowFeatures,
  waveGridFromWire,
  waveGridToWire,
  waveGridUrl,
  wavePixel,
  type Coastline,
} from "./waveLayer";
import { SKY_LATS, SKY_LNGS } from "./weatherGrid";

const ROWS = SKY_LATS.length;
const COLS = SKY_LNGS.length;
const N = ROWS * COLS;

function body(h: (i: number) => number | null, d: (i: number) => number | null = () => 270) {
  return Array.from({ length: N }, (_, i) => ({
    hourly: { time: ["2026-09-25T10:00"], wave_height: [h(i)], wave_direction: [h(i) == null ? null : d(i)] },
  }));
}

describe("waveGridUrl", () => {
  it("usa la Marine API con altezza e direzione, un punto per incrocio", () => {
    const url = new URL(waveGridUrl());
    expect(url.hostname).toBe("marine-api.open-meteo.com");
    expect(url.searchParams.get("hourly")).toBe("wave_height,wave_direction");
    expect(url.searchParams.get("latitude")!.split(",")).toHaveLength(N);
  });
});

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

describe("parseWaveGrid", () => {
  it("i punti di terra (null) vengono riempiti dal mare vicino", () => {
    const g = parseWaveGrid(body((i) => (i % 2 ? null : 0.8)));
    expect([...g.heightM[0]].every((v) => Number.isFinite(v))).toBe(true);
  });
});

describe("wavePixel", () => {
  it("usa le 6 fasce decise: verde chiaro < 0.2, verde scuro < 0.7, blu < 1.5, viola chiaro < 2.5, viola scuro < 3.5, rosso", () => {
    expect(wavePixel(0.1).slice(0, 3)).toEqual([134, 239, 172]);
    expect(wavePixel(0.5).slice(0, 3)).toEqual([22, 163, 74]);
    expect(wavePixel(1).slice(0, 3)).toEqual([59, 130, 246]);
    expect(wavePixel(2).slice(0, 3)).toEqual([167, 139, 250]);
    expect(wavePixel(3).slice(0, 3)).toEqual([124, 58, 237]);
    expect(wavePixel(4).slice(0, 3)).toEqual([244, 88, 106]);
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
    const g = parseWaveGrid(body((i) => (i % COLS < COLS / 2 ? 0.1 : 1)));
    const sites = arrowSites({ stepDeg: 0.1, minzoom: 9, maxzoom: 24 }, landTester(island), coastTouchTester(island), [], []);
    const fc = waveArrowFeatures(g, 0, sites);
    expect(fc.features.length).toBeGreaterThan(0);
    for (const f of fc.features) expect(f.properties.h).toBeGreaterThanOrEqual(0.2);
  });

  it("il simbolo punta dove VA l'onda: onda da ovest (270°) → rotta 90°", () => {
    const g = parseWaveGrid(body(() => 1, () => 270));
    const fc = waveArrowFeatures(g, 0, [[8, 40], [9.8, 39]]);
    for (const f of fc.features) expect(f.properties.rot).toBeCloseTo(90, 3);
  });
});

describe("waveGridToWire / waveGridFromWire", () => {
  it("andata e ritorno conservano i valori (arrotondati al cm e al grado)", () => {
    const g = parseWaveGrid(body((i) => 0.1234 + i / 1000, (i) => (i * 7.4) % 360));
    const back = waveGridFromWire(JSON.parse(JSON.stringify(waveGridToWire(g))));
    expect(back.times).toEqual(g.times);
    for (let i = 0; i < N; i++) {
      expect(back.heightM[0][i]).toBeCloseTo(g.heightM[0][i], 2);
      expect(Math.abs(back.dirDeg[0][i] - g.dirDeg[0][i])).toBeLessThanOrEqual(0.5);
    }
  });
});
