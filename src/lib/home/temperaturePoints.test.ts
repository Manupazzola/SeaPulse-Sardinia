import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { landTester, type Coastline } from "./waveLayer";

const ROOT = join(__dirname, "../../..");
const sql = readFileSync(join(ROOT, "supabase/migrations/0035_temperature_points_coasts.sql"), "utf8");
const coast = JSON.parse(readFileSync(join(ROOT, "public/coastline.json"), "utf8")) as Coastline;
const points = [...sql.matchAll(/^ {2}\('([a-z-]+)', '.+', ([\d.]+), ([\d.]+), '(aria|acqua)'\)/gm)].map(
  ([, slug, lat, lng, measure]) => ({ slug, lat: Number(lat), lng: Number(lng), measure }),
);

describe("temperature a ovest, sud ed est (0035)", () => {
  it("dieci coppie: aria a terra, acqua in mare", () => {
    const isLand = landTester(coast);
    expect(points).toHaveLength(20);
    expect(new Set(points.map((p) => p.slug)).size).toBe(20);
    for (const p of points) expect([p.slug, isLand(p.lng, p.lat)]).toEqual([p.slug, p.measure === "aria"]);
  });
});
