import { COAST_TILES_URL } from "./basemap";

/** Zoom delle tessere dell'ortofoto usate per le miniature (≈ 0,46 km per tessera a 40° di latitudine). */
export const THUMB_ZOOM = 16;

/**
 * Zoom di riserva: lo zoom 16 esiste solo attorno agli spot presenti alla data dell'ultima
 * rigenerazione della mappa (basemap-build.yml); per uno spot nuovo c'è solo il 14-15.
 */
export const THUMB_FALLBACK_ZOOM = 15;

/** Posizione (in tessere, frazionaria) di un punto nello schema XYZ a `z`. */
export function tilePosition(lat: number, lng: number, z = THUMB_ZOOM): { x: number; y: number } {
  const n = 2 ** z;
  const rad = (lat * Math.PI) / 180;
  return { x: ((lng + 180) / 360) * n, y: ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * n };
}

export type ThumbTile = { url: string; left: number; top: number; center: boolean };

/**
 * Griglia 3×3 di tessere dell'ortofoto attorno al punto, come posizioni in
 * pixel già centrate sul punto: la miniatura è un contenitore che mostra la
 * parte centrale (una tessera ≈ una miniatura), niente servizi esterni.
 * `tilePx` = lato con cui si disegna ogni tessera.
 */
export function thumbTiles(lat: number, lng: number, tilePx: number, boxPx: number, z = THUMB_ZOOM): ThumbTile[] {
  const { x, y } = tilePosition(lat, lng, z);
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  const tiles: ThumbTile[] = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      tiles.push({
        url: `${COAST_TILES_URL}/${z}/${cx + dx}/${cy + dy}.webp`,
        left: boxPx / 2 + (cx + dx - x) * tilePx,
        top: boxPx / 2 + (cy + dy - y) * tilePx,
        center: dx === 0 && dy === 0,
      });
    }
  }
  return tiles;
}
