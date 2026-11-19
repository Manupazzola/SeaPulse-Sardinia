/**
 * Genera `public/skeleton-sardegna.webp`: la foto dell'isola che lo scheletro
 * della home mostra mentre la mappa carica (Lighthouse/4G in spiaggia: la prima
 * cosa grande sullo schermo arriva con l'HTML, senza aspettare MapLibre).
 *
 * Fonte: le NOSTRE tessere Sentinel-2 (seapulse-sat, zoom 7, 512 px), le stesse
 * che la mappa usa all'apertura; area SAT_COVERAGE_BOUNDS, misura in pixel quella
 * che la mappa avrà all'apertura (photoPlacement), così l'isola non salta quando
 * la mappa arriva. Nessun dato meteo: è solo il fondo.
 *
 * Uso: npx tsx scripts/build-skeleton-photo.mts
 * Da rilanciare se cambiano il mosaico, SAT_COVERAGE_BOUNDS, MAP_OPEN_ZOOM o il centro.
 */
import { writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { photoPlacement, SAT_COVERAGE_BOUNDS, SAT_TILES_URL } from "../src/lib/home/basemap";

const Z = 7;
const TILE = 512;
const QUALITY = 55;

const world = TILE * 2 ** Z;
const px = (lng: number) => ((lng + 180) / 360) * world;
const py = (lat: number) =>
  ((1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2) * world;

const [w, s, e, n] = SAT_COVERAGE_BOUNDS;
const x0 = px(w), x1 = px(e), y0 = py(n), y1 = py(s);
const tx0 = Math.floor(x0 / TILE), tx1 = Math.floor(x1 / TILE);
const ty0 = Math.floor(y0 / TILE), ty1 = Math.floor(y1 / TILE);

const tiles: OverlayOptions[] = [];
for (let tx = tx0; tx <= tx1; tx++) {
  for (let ty = ty0; ty <= ty1; ty++) {
    const url = `${SAT_TILES_URL}/${Z}/${tx}/${ty}.webp`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const png = await sharp(Buffer.from(await res.arrayBuffer())).png().toBuffer();
    tiles.push({ input: png, left: (tx - tx0) * TILE, top: (ty - ty0) * TILE });
  }
}

const mosaic = await sharp({
  create: { width: (tx1 - tx0 + 1) * TILE, height: (ty1 - ty0 + 1) * TILE, channels: 3, background: "#000" },
})
  .composite(tiles)
  .png()
  .toBuffer();

const target = photoPlacement(SAT_COVERAGE_BOUNDS);
const out = await sharp(mosaic)
  .extract({
    left: Math.round(x0 - tx0 * TILE),
    top: Math.round(y0 - ty0 * TILE),
    width: Math.round(x1 - x0),
    height: Math.round(y1 - y0),
  })
  .resize(Math.round(target.width), Math.round(target.height))
  .webp({ quality: QUALITY })
  .toBuffer();

const dest = path.join(process.cwd(), "public", "skeleton-sardegna.webp");
await writeFile(dest, out);
console.log(`${dest}: ${Math.round(target.width)}×${Math.round(target.height)} px, ${(out.length / 1024).toFixed(1)} KB`);
