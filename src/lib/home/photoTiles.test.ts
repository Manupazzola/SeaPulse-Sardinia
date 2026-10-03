import { describe, expect, it } from "vitest";
import { THUMB_FALLBACK_ZOOM, thumbTiles, tilePosition } from "./photoTiles";

describe("photoTiles", () => {
  it("posizione XYZ: (0°, 0°) a zoom 1 è il centro delle 2×2 tessere", () => {
    const p = tilePosition(0, 0, 1);
    expect(p.x).toBeCloseTo(1, 6);
    expect(p.y).toBeCloseTo(1, 6);
  });

  it("griglia 3×3: la tessera centrale ha il punto esattamente al centro del riquadro", () => {
    const lat = 40.82;
    const lng = 8.46;
    const tiles = thumbTiles(lat, lng, 100, 96);
    expect(tiles).toHaveLength(9);
    const { x, y } = tilePosition(lat, lng);
    const center = tiles.find((t) => t.url.endsWith(`/${Math.floor(x)}/${Math.floor(y)}.webp`))!;
    // il punto cade a (x - floor(x)) * 100 px dentro la tessera centrale
    expect(center.left + (x - Math.floor(x)) * 100).toBeCloseTo(48, 6);
    expect(center.top + (y - Math.floor(y)) * 100).toBeCloseTo(48, 6);
  });

  it("zoom di riserva: stesse 9 tessere a z15 e una sola marcata come centrale", () => {
    const tiles = thumbTiles(39.2051, 9.1668, 200, 96, THUMB_FALLBACK_ZOOM);
    expect(tiles).toHaveLength(9);
    expect(tiles.every((t) => t.url.includes(`/${THUMB_FALLBACK_ZOOM}/`))).toBe(true);
    expect(tiles.filter((t) => t.center)).toHaveLength(1);
  });
});
