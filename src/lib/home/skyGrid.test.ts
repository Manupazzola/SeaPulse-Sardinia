import { describe, expect, it } from "vitest";
import {
  parseSkyGrid,
  renderSkyPixels,
  sampleGrid,
  skyGridUrl,
  skyPixel,
  SKY_LATS,
  SKY_LNGS,
  type SkyGrid,
} from "./skyGrid";

const N = SKY_LATS.length * SKY_LNGS.length;

function fakeBody(cloud: (i: number) => number, precip: (i: number) => number) {
  return Array.from({ length: N }, (_, i) => ({
    hourly: { time: ["2026-09-25T10:00", "2026-09-25T11:00"], cloud_cover: [cloud(i), 0], precipitation: [precip(i), null] },
  }));
}

describe("skyGridUrl", () => {
  it("chiede un punto per ogni incrocio della griglia, coordinate appaiate", () => {
    const url = new URL(skyGridUrl());
    const lat = url.searchParams.get("latitude")!.split(",");
    const lng = url.searchParams.get("longitude")!.split(",");
    expect(lat).toHaveLength(N);
    expect(lng).toHaveLength(N);
    expect(url.searchParams.get("hourly")).toBe("cloud_cover,precipitation");
    expect(url.searchParams.get("timezone")).toBe("GMT");
  });
});

describe("parseSkyGrid", () => {
  it("taglia le ore a YYYY-MM-DDTHH e tratta i null come zero", () => {
    const g = parseSkyGrid(fakeBody(() => 50, () => 2));
    expect(g.times).toEqual(["2026-09-25T10", "2026-09-25T11"]);
    expect(g.cloudPct[0][0]).toBe(50);
    expect(g.precipMm[1][0]).toBe(0);
  });

  it("rifiuta una griglia incompleta", () => {
    expect(() => parseSkyGrid(fakeBody(() => 0, () => 0).slice(1))).toThrow();
  });
});

describe("sampleGrid", () => {
  it("interpola a metà tra due punti vicini", () => {
    // valore = indice di colonna: tra la colonna 0 e 1 deve dare 0.5
    const g: SkyGrid = parseSkyGrid(fakeBody((i) => i % SKY_LNGS.length, () => 0));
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
    const g = parseSkyGrid(fakeBody(() => 100, () => 0));
    const { data, height } = renderSkyPixels(g, 0, 40);
    expect(data.length).toBe(40 * height * 4);
    const centre = ((Math.floor(height / 2) * 40 + 20) * 4) + 3;
    expect(data[3]).toBeLessThan(data[centre]); // angolo sfumato, centro pieno
  });
});
