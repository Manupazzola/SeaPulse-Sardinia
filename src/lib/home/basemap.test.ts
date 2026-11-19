import { describe, expect, it } from "vitest";
import { MAP_OPEN_CENTER, MAP_OPEN_ZOOM, photoPlacement, SAT_COVERAGE_BOUNDS } from "./basemap";

describe("photoPlacement", () => {
  it("un'area centrata sul centro della mappa sta centrata sullo schermo", () => {
    const [lng, lat] = MAP_OPEN_CENTER;
    const p = photoPlacement([lng - 1, lat - 1, lng + 1, lat + 1]);
    expect(p.left).toBeCloseTo(-p.width / 2, 6);
    // in Mercatore la metà nord è un po' più alta della metà sud
    expect(-p.top).toBeGreaterThan(p.height / 2);
    expect(-p.top).toBeLessThan(p.height * 0.51);
  });

  it("a zoom 0 un grado di longitudine vale 512/360 px", () => {
    const p = photoPlacement([0, -1, 1, 1], [0, 0], 0);
    expect(p.width).toBeCloseTo(512 / 360, 9);
    expect(p.left).toBeCloseTo(0, 9);
  });

  it("ogni zoom in più raddoppia le misure", () => {
    const a = photoPlacement(SAT_COVERAGE_BOUNDS, MAP_OPEN_CENTER, 7);
    const b = photoPlacement(SAT_COVERAGE_BOUNDS, MAP_OPEN_CENTER, 8);
    expect(b.width).toBeCloseTo(a.width * 2, 6);
    expect(b.top).toBeCloseTo(a.top * 2, 6);
  });

  it("la foto dell'isola all'apertura è grande quanto uno schermo di telefono", () => {
    const p = photoPlacement(SAT_COVERAGE_BOUNDS, MAP_OPEN_CENTER, MAP_OPEN_ZOOM);
    expect(p.width).toBeGreaterThan(350);
    expect(p.width).toBeLessThan(450);
    expect(p.height).toBeGreaterThan(600);
    expect(p.height).toBeLessThan(800);
  });
});
