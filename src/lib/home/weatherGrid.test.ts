import { describe, expect, it } from "vitest";
import {
  edgeFade,
  hoursFrom,
  packSeries,
  unpackSeries,
  parseWeatherGrid,
  renderSkyPixels,
  renderWindPixels,
  sampleGrid,
  weatherGridUrl,
  skyPixel,
  windArrowFeatures,
  windPixel,
  SKY_LATS,
  SKY_LNGS,
  type WeatherGrid,
} from "./weatherGrid";

const N = SKY_LATS.length * SKY_LNGS.length;

function fakeBody(
  cloud: (i: number) => number,
  precip: (i: number) => number,
  wind: (i: number) => number = () => 5,
  dir: (i: number) => number = () => 0,
) {
  return Array.from({ length: N }, (_, i) => ({
    hourly: {
      time: ["2026-09-25T10:00", "2026-09-25T11:00"],
      cloud_cover: [cloud(i), 0],
      precipitation: [precip(i), null],
      wind_speed_10m: [wind(i), null],
      wind_direction_10m: [dir(i), null],
    },
  }));
}

describe("weatherGridUrl", () => {
  it("chiede un punto per ogni incrocio della griglia, coordinate appaiate", () => {
    const url = new URL(weatherGridUrl());
    const lat = url.searchParams.get("latitude")!.split(",");
    const lng = url.searchParams.get("longitude")!.split(",");
    expect(lat).toHaveLength(N);
    expect(lng).toHaveLength(N);
    expect(url.searchParams.get("hourly")).toBe("cloud_cover,precipitation,wind_speed_10m,wind_direction_10m");
    expect(url.searchParams.get("wind_speed_unit")).toBe("kn");
    expect(url.searchParams.get("timezone")).toBe("GMT");
  });
});

describe("parseSkyGrid", () => {
  it("taglia le ore a YYYY-MM-DDTHH e tratta i null come zero", () => {
    const g = parseWeatherGrid(fakeBody(() => 50, () => 2));
    expect(g.times).toEqual(["2026-09-25T10", "2026-09-25T11"]);
    expect(g.cloudPct[0][0]).toBe(50);
    expect(g.precipMm[1][0]).toBe(0);
  });

  it("rifiuta una griglia incompleta", () => {
    expect(() => parseWeatherGrid(fakeBody(() => 0, () => 0).slice(1))).toThrow();
  });
});

describe("sampleGrid", () => {
  it("interpola a metà tra due punti vicini", () => {
    // valore = indice di colonna: tra la colonna 0 e 1 deve dare 0.5
    const g: WeatherGrid = parseWeatherGrid(fakeBody((i) => i % SKY_LNGS.length, () => 0));
    const mid = sampleGrid(g, g.cloudPct[0], SKY_LATS[2], (SKY_LNGS[0] + SKY_LNGS[1]) / 2);
    expect(mid).toBeCloseTo(0.5, 5);
  });
});

describe("skyPixel", () => {
  it("cielo sereno e asciutto = trasparente", () => {
    expect(skyPixel(0, 0)[3]).toBe(0);
  });
  it("più nuvole = velo più opaco", () => {
    expect(skyPixel(100, 0)[3]).toBeGreaterThan(skyPixel(30, 0)[3]);
  });
  it("sotto 0.1 mm la pioggia non si disegna", () => {
    expect(skyPixel(0, 0.05)).toEqual(skyPixel(0, 0));
  });
  it("pioggia forte più opaca e più viola di quella leggera", () => {
    const light = skyPixel(0, 0.2);
    const heavy = skyPixel(0, 15);
    expect(heavy[3]).toBeGreaterThan(light[3]);
    expect(heavy[1]).toBeLessThan(light[1] - 80); // molto meno verde: da azzurro a viola
  });
});

describe("renderSkyPixels", () => {
  it("produce un'immagine RGBA della larghezza chiesta, con bordo sfumato", () => {
    const g = parseWeatherGrid(fakeBody(() => 100, () => 0));
    const { data, height } = renderSkyPixels(g, 0, 40);
    expect(data.length).toBe(40 * height * 4);
    const centre = ((Math.floor(height / 2) * 40 + 20) * 4) + 3;
    expect(data[3]).toBeLessThan(data[centre]); // angolo sfumato, centro pieno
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
  it("usa le fasce: verde chiaro < 6, verde scuro 6-12, giallo 12-20, rosso ≥ 20", () => {
    expect(windPixel(5.9).slice(0, 3)).toEqual([134, 239, 172]);
    expect(windPixel(11.9).slice(0, 3)).toEqual([22, 163, 74]);
    expect(windPixel(12).slice(0, 3)).toEqual([251, 191, 36]);
    expect(windPixel(20).slice(0, 3)).toEqual([244, 88, 106]);
  });
  it("calma più trasparente del vento forte", () => {
    expect(windPixel(2)[3]).toBeLessThan(windPixel(25)[3]);
  });
});

describe("renderWindPixels", () => {
  it("disegna il livello vento con la stessa sfumatura ai bordi", () => {
    const g = parseWeatherGrid(fakeBody(() => 0, () => 0, () => 15));
    const { data, height } = renderWindPixels(g, 0, 40);
    const centre = (Math.floor(height / 2) * 40 + 20) * 4;
    expect([data[centre], data[centre + 1], data[centre + 2]]).toEqual([251, 191, 36]);
    expect(data[3]).toBe(0);
  });
});

describe("windArrowFeatures", () => {
  it("freccia rivolta dove SOFFIA: vento da nord (0°) → rotta 180°", () => {
    const g = parseWeatherGrid(fakeBody(() => 0, () => 0, () => 10, () => 0));
    const fc = windArrowFeatures(g, 0, 0.5);
    expect(fc.features.length).toBeGreaterThan(0);
    for (const f of fc.features) {
      expect(f.properties.rot).toBeCloseTo(180, 5);
      expect(f.properties.kt).toBeCloseTo(10, 5);
    }
  });

  it("interpola la direzione su u/v: tra 350° e 10° dà ~0°, non 180°", () => {
    const g = parseWeatherGrid(fakeBody(() => 0, () => 0, () => 10, (i) => (i % 2 === 0 ? 350 : 10)));
    const fc = windArrowFeatures(g, 0, 0.3);
    for (const f of fc.features) {
      const rot = f.properties.rot;
      expect(Math.min(Math.abs(rot - 180), 360 - Math.abs(rot - 180))).toBeLessThan(15);
    }
  });

  it("niente frecce dove il livello è sfumato via (bordo)", () => {
    const g = parseWeatherGrid(fakeBody(() => 0, () => 0));
    const fc = windArrowFeatures(g, 0, 0.1);
    const corner = fc.features.find(
      (f) => f.geometry.coordinates[0] < 7.35 && f.geometry.coordinates[1] < 38.25,
    );
    expect(corner).toBeUndefined();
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
