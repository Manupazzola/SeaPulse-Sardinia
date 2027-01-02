import { createExpression } from "@maplibre/maplibre-gl-style-spec";
import { describe, expect, it } from "vitest";
import {
  areaFade,
  edgeFade,
  gridArea,
  GRID_BOUNDS,
  inArea,
  SKY_BOUNDS,
  weatherGridFromWire,
  weatherGridToWire,
  hoursFrom,
  packSeries,
  unpackSeries,
  cloudPixel,
  rainPixel,
  renderCloudPixels,
  renderRainPixels,
  renderWindPixels,
  sampleGrid,
  windArrowFeatures,
  windLabel,
  windPixel,
  GRID_LATS,
  GRID_LNGS,
  type WeatherGrid,
} from "./weatherGrid";

const N = GRID_LATS.length * GRID_LNGS.length;

/** Griglia di prova di 2 ore; la seconda ora è tutta a zero. */
function makeGrid(
  cloud: (i: number) => number,
  precip: (i: number) => number,
  wind: (i: number) => number = () => 5,
  dir: (i: number) => number = () => 0,
): WeatherGrid {
  const series = (f: (i: number) => number) => [Float32Array.from({ length: N }, (_, i) => f(i)), new Float32Array(N)];
  return {
    lats: GRID_LATS,
    lngs: GRID_LNGS,
    times: ["2026-09-25T10", "2026-09-25T11"],
    cloudPct: series(cloud),
    precipMm: series(precip),
    windKt: series(wind),
    windDirDeg: series(dir),
  };
}

describe("sampleGrid", () => {
  it("interpola a metà tra due punti vicini", () => {
    // valore = indice di colonna: tra la colonna 0 e 1 deve dare 0.5
    const g: WeatherGrid = makeGrid((i) => i % GRID_LNGS.length, () => 0);
    const mid = sampleGrid(g, g.cloudPct[0], GRID_LATS[2], (GRID_LNGS[0] + GRID_LNGS[1]) / 2);
    expect(mid).toBeCloseTo(0.5, 5);
  });
});

describe("cloudPixel", () => {
  it("cielo sereno = trasparente, coperto = velo pieno", () => {
    expect(cloudPixel(0)[3]).toBe(0);
    expect(cloudPixel(100)[3]).toBe(Math.round(0.62 * 255));
  });
  it("più nuvole = velo più opaco, bianco sempre", () => {
    expect(cloudPixel(100)[3]).toBeGreaterThan(cloudPixel(30)[3]);
    expect(cloudPixel(30).slice(0, 3)).toEqual(cloudPixel(100).slice(0, 3));
  });
  it("valori fuori scala vengono tagliati a 0–100", () => {
    expect(cloudPixel(-20)).toEqual(cloudPixel(0));
    expect(cloudPixel(140)).toEqual(cloudPixel(100));
  });
});

describe("rainPixel", () => {
  it("asciutto o sotto 0.1 mm = trasparente, anche con NaN", () => {
    expect(rainPixel(0)[3]).toBe(0);
    expect(rainPixel(0.05)[3]).toBe(0);
    expect(rainPixel(NaN)[3]).toBe(0);
  });
  it("pioggia forte più opaca e più viola di quella leggera", () => {
    const light = rainPixel(0.2);
    const heavy = rainPixel(15);
    expect(light[3]).toBeGreaterThan(0);
    expect(heavy[3]).toBeGreaterThan(light[3]);
    expect(heavy[1]).toBeLessThan(light[1] - 80); // molto meno verde: da azzurro a viola
  });
  it("la pioggia non dipende dalle nuvole: niente velo bianco mescolato", () => {
    expect(rainPixel(1).slice(0, 3)).toEqual([74, 163, 240]);
  });
});

describe("renderCloudPixels / renderRainPixels", () => {
  it("nuvole: immagine RGBA della larghezza chiesta, con bordo sfumato", () => {
    const g = makeGrid(() => 100, () => 0);
    const { data, height } = renderCloudPixels(g, 0, 40);
    expect(data.length).toBe(40 * height * 4);
    const centre = ((Math.floor(height / 2) * 40 + 20) * 4) + 3;
    expect(data[3]).toBeLessThan(data[centre]); // angolo sfumato, centro pieno
  });
  it("pioggia: ignora le nuvole, disegna solo i mm", () => {
    const g = makeGrid(() => 100, () => 0);
    const dry = renderRainPixels(g, 0, 40);
    expect(Array.from(dry.data).every((v) => v === 0)).toBe(true);
    const wet = makeGrid(() => 0, () => 5);
    const { data, height } = renderRainPixels(wet, 0, 40);
    const centre = ((Math.floor(height / 2) * 40 + 20) * 4) + 3;
    expect(data[centre]).toBeGreaterThan(0);
  });
});

describe("edgeFade", () => {
  it("pieno sopra l'isola, trasparente al bordo, in mezzo scende senza salti", () => {
    expect(edgeFade(0)).toBe(1);
    expect(edgeFade(0.7)).toBe(1);
    expect(edgeFade(1)).toBe(0);
    const mid = edgeFade(0.88);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(edgeFade(0.8)).toBeGreaterThan(edgeFade(0.9));
  });
});

describe("windPixel", () => {
  it("sfuma nodo per nodo tra i gradini ogni 5 kt, oltre 30 kt resta pieno", () => {
    expect(windPixel(0).slice(0, 3)).toEqual([238, 236, 250]);
    expect(windPixel(15).slice(0, 3)).toEqual([146, 120, 228]);
    // a metà tra 10 e 15 kt: a metà tra i due colori
    expect(windPixel(12.5).slice(0, 3)).toEqual([163, 141, 233]);
    expect(windPixel(30).slice(0, 3)).toEqual([69, 32, 158]);
    expect(windPixel(45).slice(0, 3)).toEqual([69, 32, 158]);
  });
  it("12 e 18 kt hanno colori diversi (prima stavano nella stessa fascia)", () => {
    expect(windPixel(12).slice(0, 3)).not.toEqual(windPixel(18).slice(0, 3));
  });
  it("calma più trasparente del vento forte", () => {
    expect(windPixel(2)[3]).toBeLessThan(windPixel(25)[3]);
  });
});

describe("renderWindPixels", () => {
  it("disegna il livello vento con la stessa sfumatura ai bordi", () => {
    const g = makeGrid(() => 0, () => 0, () => 15);
    const { data, width, height, area } = renderWindPixels(g, 0);
    const centre = (Math.floor(height / 2) * width + Math.floor(width / 2)) * 4;
    expect([data[centre], data[centre + 1], data[centre + 2]]).toEqual([146, 120, 228]);
    expect(data[centre + 3]).toBeGreaterThan(0);
    expect(data[3]).toBe(0);
    expect(area).toEqual(GRID_BOUNDS);
  });

  it("copre solo l'area della griglia ricevuta: una griglia piccola non viene stirata", () => {
    const lats = [39.0, 39.3, 39.6];
    const lngs = [8.0, 8.3, 8.6, 8.9];
    const one = () => [Float32Array.from({ length: 12 }, () => 15)];
    const small: WeatherGrid = {
      lats,
      lngs,
      times: ["2026-09-25T10"],
      cloudPct: one(),
      precipMm: one(),
      windKt: one(),
      windDirDeg: one(),
    };
    expect(renderWindPixels(small, 0).area).toEqual({ latMin: 39.0, latMax: 39.6, lngMin: 8.0, lngMax: 8.9 });
    for (const f of windArrowFeatures(small, 0, 0.1).features) {
      expect(inArea(gridArea(small), f.geometry.coordinates[1], f.geometry.coordinates[0])).toBe(true);
    }
  });

  it("dove il vento manca (NaN) non c'è colore né freccia", () => {
    const g = makeGrid(() => 0, () => 0, () => NaN);
    const { data } = renderWindPixels(g, 0);
    expect(data.every((v) => v === 0)).toBe(true);
    expect(windArrowFeatures(g, 0, 0.6).features).toEqual([]);
    expect(windPixel(NaN)).toEqual([0, 0, 0, 0]);
  });
});

describe("reticolo e aree", () => {
  it("l'area larga contiene quella vicina e ne conserva i punti", () => {
    expect(inArea(GRID_BOUNDS, SKY_BOUNDS.latMin, SKY_BOUNDS.lngMin)).toBe(true);
    expect(inArea(GRID_BOUNDS, SKY_BOUNDS.latMax, SKY_BOUNDS.lngMax)).toBe(true);
    for (const v of [SKY_BOUNDS.latMin, SKY_BOUNDS.latMax]) expect(GRID_LATS).toContain(v);
    for (const v of [SKY_BOUNDS.lngMin, SKY_BOUNDS.lngMax]) expect(GRID_LNGS).toContain(v);
    expect(gridArea({ lats: GRID_LATS, lngs: GRID_LNGS })).toEqual(GRID_BOUNDS);
  });

  it("areaFade: pieno dentro, zero sul bordo e fuori, angoli arrotondati", () => {
    const fade = areaFade(GRID_BOUNDS);
    expect(fade(40, 9)).toBe(1); // Sardegna
    expect(fade(41.4, 2.2)).toBe(1); // Barcellona
    expect(fade(GRID_BOUNDS.latMax, 9)).toBe(0);
    expect(fade(50, 9)).toBe(0);
    expect(fade(GRID_BOUNDS.latMin + 0.1, GRID_BOUNDS.lngMin + 0.3)).toBe(0); // angolo
    expect(fade(GRID_BOUNDS.latMax - 0.15, 9)).toBeGreaterThan(0);
    expect(fade(GRID_BOUNDS.latMax - 0.15, 9)).toBeLessThan(1);
  });
});

describe("vento mancante nel formato spedito", () => {
  it("NaN viaggia come −1 e torna NaN; gli altri valori non cambiano", () => {
    const g = makeGrid(() => 40, () => 0, (i) => (i === 3 ? NaN : 12));
    const wire = weatherGridToWire(g);
    expect(JSON.stringify(wire)).not.toContain("null");
    const back = weatherGridFromWire(JSON.parse(JSON.stringify(wire)));
    expect(back.windKt[0][3]).toBeNaN();
    expect(back.windKt[0][4]).toBe(12);
    expect(back.windKt[1][3]).toBe(0); // la seconda ora della griglia di prova è a zero
    expect(back.cloudPct[0][3]).toBe(40);
  });
});

describe("windArrowFeatures", () => {
  it("freccia rivolta dove SOFFIA: vento da nord (0°) → rotta 180°", () => {
    const g = makeGrid(() => 0, () => 0, () => 10, () => 0);
    const fc = windArrowFeatures(g, 0, 0.5);
    expect(fc.features.length).toBeGreaterThan(0);
    for (const f of fc.features) {
      expect(f.properties.rot).toBeCloseTo(180, 5);
      expect(f.properties.kt).toBeCloseTo(10, 5);
    }
  });

  it("interpola la direzione su u/v: tra 350° e 10° dà ~0°, non 180°", () => {
    const g = makeGrid(() => 0, () => 0, () => 10, (i) => (i % 2 === 0 ? 350 : 10));
    const fc = windArrowFeatures(g, 0, 0.3);
    for (const f of fc.features) {
      const rot = f.properties.rot;
      expect(Math.min(Math.abs(rot - 180), 360 - Math.abs(rot - 180))).toBeLessThan(15);
    }
  });

  it("niente frecce dove il livello è sfumato via (bordo)", () => {
    const g = makeGrid(() => 0, () => 0);
    const fc = windArrowFeatures(g, 0, 0.1);
    const corner = fc.features.find(
      (f) =>
        f.geometry.coordinates[0] < GRID_BOUNDS.lngMin + 0.4 && f.geometry.coordinates[1] < GRID_BOUNDS.latMin + 0.2,
    );
    expect(corner).toBeUndefined();
    expect(fc.features.length).toBeGreaterThan(1000);
  });
});

describe("packSeries / unpackSeries / hoursFrom", () => {
  it("andata e ritorno su più ore e punti, con differenze tra ore", () => {
    const values = [Float32Array.from([1.2, 30, 7]), Float32Array.from([1.4, 29, 7]), Float32Array.from([0.9, 31, 8])];
    const packed = packSeries(values, 10);
    // punto per punto: [12, +2, -5] [300, -10, +20] [70, 0, +10]
    expect(packed).toEqual([12, 2, -5, 300, -10, 20, 70, 0, 10]);
    const back = unpackSeries(packed, 10, 3, 3);
    for (let t = 0; t < 3; t++) for (let i = 0; i < 3; i++) expect(back[t][i]).toBeCloseTo(values[t][i], 5);
  });

  it("ricostruisce le ore consecutive, anche a cavallo del mese", () => {
    expect(hoursFrom("2026-09-30T22", 4)).toEqual(["2026-09-30T22", "2026-09-30T23", "2026-10-01T00", "2026-10-01T01"]);
  });
});

describe("windLabel", () => {
  it("nodi interi sulla mappa, mai decimali (era «20,333 kt»)", () => {
    const parsed = createExpression(windLabel("it-IT"));
    if (parsed.result !== "success") throw new Error("espressione non valida");
    const text = (kt: number) => parsed.value.evaluate({ zoom: 8 }, { type: "Point", properties: { kt } });
    expect(text(20.3333)).toBe("20");
    expect(text(20.5)).toBe("21");
    expect(text(0.2)).toBe("0");
  });
});
