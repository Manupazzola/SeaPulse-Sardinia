import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";

/**
 * Mappa di base "nostra", a costo zero anche per uso commerciale (scelta con
 * l'utente, 2026-09-29): niente servizi a quote di tessere.
 *
 *  - Foto satellitare di tutta la zona a ogni zoom: mosaico SENTINEL-2 che
 *    generiamo noi (pipeline/basemap.py, mediana di più scene estive senza
 *    nuvole), tessere 512 px fino a zoom 13 (10 m/px, nativo).
 *  - Da vicino, lungo la costa: ORTOFOTO COSTA 2022 della Regione Sardegna
 *    (8 cm, CC BY 4.0), tessere trasparenti fuori dalla striscia costiera.
 *  - Etichette (città, paesi, mari): OpenFreeMap / OpenStreetMap, vettoriali.
 *
 * Le tessere sono file statici pubblicati su Cloudflare (Workers static assets:
 * richieste gratis e illimitate) e rigenerati 1-2 volte l'anno.
 *
 * Il primo strato di etichette si chiama "labels": MapView inserisce i livelli
 * colorati (vento, onde, nuvole) subito sotto quello, quindi il nome resta.
 */
export const BASEMAP_LABELS_LAYER = "labels";

/** Radici delle tessere pubblicate (z/x/y.webp). Sovrascrivibili per prove su altre pubblicazioni. */
export const SAT_TILES_URL = process.env.NEXT_PUBLIC_SAT_TILES_URL ?? "https://seapulse-sat.seapulse.workers.dev";
export const COAST_TILES_URL = process.env.NEXT_PUBLIC_COAST_TILES_URL ?? "https://seapulse-coast.seapulse.workers.dev";

/** Zoom massimi delle tessere pubblicate: oltre, la mappa ingrandisce l'ultima disponibile. */
export const SAT_MAX_ZOOM = 13;
export const COAST_MAX_ZOOM = 16;
export const COAST_MIN_ZOOM = 14;

const SEA = "#0e2a3d";

const SENTINEL_ATTRIBUTION =
  'Contains modified <a href="https://sentinels.copernicus.eu/" target="_blank" rel="noopener">Copernicus Sentinel</a> data 2025-2026';
const ORTHO_ATTRIBUTION =
  'Ortofoto costa 2022 © <a href="https://www.sardegnageoportale.it/" target="_blank" rel="noopener">Regione Autonoma della Sardegna</a> (CC BY 4.0)';

const HALO = { "text-halo-color": "rgba(6, 16, 24, 0.75)", "text-halo-width": 1.4, "text-halo-blur": 0.3 } as const;
const NAME: ExpressionSpecification = ["coalesce", ["get", "name:it"], ["get", "name"]];

export const BASEMAP_STYLE: StyleSpecification = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {
    sentinel: {
      type: "raster",
      tiles: [`${SAT_TILES_URL}/{z}/{x}/{y}.webp`],
      tileSize: 512,
      minzoom: 5,
      maxzoom: SAT_MAX_ZOOM,
      attribution: SENTINEL_ATTRIBUTION,
    },
    coast: {
      type: "raster",
      tiles: [`${COAST_TILES_URL}/{z}/{x}/{y}.webp`],
      tileSize: 256,
      minzoom: COAST_MIN_ZOOM,
      maxzoom: COAST_MAX_ZOOM,
      // area della Sardegna: fuori non si chiede niente
      bounds: [8.1, 38.84, 9.85, 41.33],
      attribution: ORTHO_ATTRIBUTION,
    },
    openfreemap: { type: "vector", url: "https://tiles.openfreemap.org/planet" },
  },
  layers: [
    { id: "sea", type: "background", paint: { "background-color": SEA } },
    { id: "sentinel", type: "raster", source: "sentinel" },
    { id: "coast", type: "raster", source: "coast", minzoom: COAST_MIN_ZOOM - 0.5 },
    {
      id: BASEMAP_LABELS_LAYER,
      type: "symbol",
      source: "openfreemap",
      "source-layer": "place",
      filter: ["in", ["get", "class"], ["literal", ["city", "town"]]],
      layout: {
        "text-field": NAME,
        "text-font": ["Noto Sans Bold"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 6, 11, 10, 14],
        "text-max-width": 8,
      },
      paint: { "text-color": "#f4f7f9", ...HALO },
    },
    {
      id: "labels-villages",
      type: "symbol",
      source: "openfreemap",
      "source-layer": "place",
      minzoom: 10,
      filter: ["in", ["get", "class"], ["literal", ["village", "hamlet", "suburb"]]],
      layout: {
        "text-field": NAME,
        "text-font": ["Noto Sans Regular"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 10, 11, 14, 13],
        "text-max-width": 8,
      },
      paint: { "text-color": "#e6edf1", ...HALO },
    },
    {
      id: "labels-sea",
      type: "symbol",
      source: "openfreemap",
      "source-layer": "water_name",
      filter: ["in", ["get", "class"], ["literal", ["sea", "ocean", "bay", "strait"]]],
      layout: {
        "text-field": NAME,
        "text-font": ["Noto Sans Italic"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 5, 11, 10, 14],
        "text-letter-spacing": 0.1,
        "text-max-width": 8,
      },
      paint: { "text-color": "#bfe3f5", ...HALO },
    },
  ],
};

/** Stile per le mini-mappe (vista satellitare dello spot): solo foto, niente etichette né mare di riserva scuro. */
export const PHOTO_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    sentinel: BASEMAP_STYLE.sources.sentinel,
    coast: BASEMAP_STYLE.sources.coast,
  },
  layers: [
    { id: "sea", type: "background", paint: { "background-color": SEA } },
    { id: "sentinel", type: "raster", source: "sentinel" },
    { id: "coast", type: "raster", source: "coast", minzoom: COAST_MIN_ZOOM - 0.5 },
  ],
};
