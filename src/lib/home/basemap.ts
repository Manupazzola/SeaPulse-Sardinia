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

/**
 * Area coperta dal mosaico Sentinel (BBOX_ISOLA di basemap-build.yml, 7.9 38.7 10.0 41.5, ridotta di
 * ~0,05° per i bordi); fuori le tessere sono nere. Il margine tra quest'area e la costa è ~0,1° a sud
 * ed est, più largo altrove.
 */
export const SAT_COVERAGE_BOUNDS: [number, number, number, number] = [7.95, 38.75, 9.98, 41.47];

/** Fondo mare: tono medio del mare al largo nel mosaico (~rgb 31,41,66), così il raccordo non si nota. */
export const MAP_SEA_COLOR = "#1f2942";
const SEA = MAP_SEA_COLOR;
/** Terra fuori dalla foto: la foto sfuma in questo tono, il mare vettoriale ci sta sopra. */
const LAND = "#5a6450";
/** Mare stilizzato (zoom bassi): il blu scuro scelto dall'autore (stesso tono del mare al largo nel mosaico). */
const SEA_FILL = SEA;

/** Solo la Sardegna: le etichette di città e paesi fuori da qui (Corsica, Italia) non servono. */
const LABEL_AREA: ExpressionSpecification = [
  "within",
  {
    type: "Polygon",
    coordinates: [[[8.0, 38.8], [9.95, 38.8], [9.95, 41.33], [8.0, 41.33], [8.0, 38.8]]],
  },
];

/**
 * Limiti di panoramica: tutta l'area delle macchie di vento e onde (GRID_BOUNDS in weatherGrid.ts,
 * Mediterraneo occidentale, 10/11/2026) più un margine, perché il bordo dello schermo non coincida
 * mai col bordo dei dati. Fuori dalla foto della Sardegna: terra a tinta unita e mare vettoriale.
 */
export const MAP_MAX_BOUNDS: [number, number, number, number] = [-2.5, 34.0, 18.5, 45.5];
/** Zoom di apertura: l'isola intera sta nello schermo di un telefono in verticale (iPhone 13). */
export const MAP_OPEN_ZOOM = 7.1;
/** Centro di apertura [lng, lat]. */
export const MAP_OPEN_CENTER: [number, number] = [9.0, 40.05];

/** Foto statica dell'isola mostrata nello scheletro mentre la mappa carica (scripts/build-skeleton-photo.mts). */
export const SKELETON_PHOTO_SRC = "/skeleton-sardegna.webp";

/** Mercatore normalizzato 0–1 (come MapLibre). */
const mercX = (lng: number) => (lng + 180) / 360;
const mercY = (lat: number) =>
  (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;

/**
 * Posizione in pixel CSS di un'immagine che copre `bounds` [o, s, e, n], rispetto al
 * centro dello schermo, quando la mappa è centrata su `center` a `zoom` (mondo di
 * 512 px a zoom 0, come MapLibre). Lo scheletro mette la foto esattamente dove la
 * mappa disegnerà l'isola: quando la mappa arriva, l'isola non si sposta.
 */
export function photoPlacement(
  bounds: [number, number, number, number],
  center: [number, number] = MAP_OPEN_CENTER,
  zoom: number = MAP_OPEN_ZOOM,
): { left: number; top: number; width: number; height: number } {
  const world = 512 * 2 ** zoom;
  const [w, s, e, n] = bounds;
  return {
    left: (mercX(w) - mercX(center[0])) * world,
    top: (mercY(n) - mercY(center[1])) * world,
    width: (mercX(e) - mercX(w)) * world,
    height: (mercY(s) - mercY(n)) * world,
  };
}
/** Zoom minimo: dalle Baleari al Tirreno su uno schermo largo; su un telefono in verticale circa
 *  metà dell'area per volta. */
export const MAP_MIN_ZOOM = 5.5;

const FEATHER_STEPS = 10;
const FEATHER_STEP_DEG = 0.01;
const FEATHER_OPACITY = 0.3;

/** Mondo intero con un buco: il buco è l'area coperta ristretta di `inset` gradi. */
function outsideCoverage(inset: number): GeoJSON.Feature<GeoJSON.Polygon> {
  const [w, s, e, n] = SAT_COVERAGE_BOUNDS;
  return {
    type: "Feature",
    properties: {},
    geometry: {
      type: "Polygon",
      coordinates: [
        [[-30, 20], [60, 20], [60, 60], [-30, 60], [-30, 20]],
        [[w + inset, s + inset], [e - inset, s + inset], [e - inset, n - inset], [w + inset, n - inset], [w + inset, s + inset]],
      ],
    },
  };
}

/**
 * Copre di mare pieno tutto ciò che sta fuori dall'area con foto e sfuma il bordo verso l'interno:
 * dieci strati semitrasparenti con il buco sempre più stretto.
 */
const FEATHER_SOURCES: StyleSpecification["sources"] = Object.fromEntries(
  Array.from({ length: FEATHER_STEPS }, (_, k) => [
    `satmask-${k}`,
    { type: "geojson", data: outsideCoverage(k * FEATHER_STEP_DEG) } as const,
  ]),
);
const FEATHER_LAYERS: StyleSpecification["layers"] = Array.from({ length: FEATHER_STEPS }, (_, k) => ({
  id: `satmask-${k}`,
  type: "fill" as const,
  source: `satmask-${k}`,
  paint: { "fill-color": LAND, "fill-opacity": FEATHER_OPACITY, "fill-antialias": false },
}));

/**
 * Licenza dell'ortofoto letta alla fonte il 12/11/2026: la scheda di metadati della Regione
 * (R_SARDEG:62acc7a3-be56-4123-a90e-d41f28d6787f, "Mosaico delle Ortofoto del Rilievo Aereo
 * costiero Anno 2022") indica CC BY 4.0. La CC BY chiede paternità, link alla licenza e
 * l'indicazione delle modifiche: per questo la dicitura dice "ritagliata e ricompressa".
 * NON è l'ortofoto AGEA 2022 (livello Mosaico_2022_GB): quella è solo per fini istituzionali.
 */
const SENTINEL_ATTRIBUTION =
  'Contains modified <a href="https://sentinels.copernicus.eu/" target="_blank" rel="noopener">Copernicus Sentinel</a> data 2025-2026';
const ORTHO_ATTRIBUTION =
  'Ortofoto costa 2022 © <a href="https://www.sardegnageoportale.it/" target="_blank" rel="noopener">Regione Autonoma della Sardegna</a> (<a href="https://creativecommons.org/licenses/by/4.0/deed.it" target="_blank" rel="noopener">CC BY 4.0</a>, ritagliata e ricompressa)';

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
    ...FEATHER_SOURCES,
  },
  layers: [
    { id: "sea", type: "background", paint: { "background-color": LAND } },
    { id: "sentinel", type: "raster", source: "sentinel" },
    ...FEATHER_LAYERS,
    // mare stilizzato sopra la foto agli zoom bassi (il mare del mosaico è scuro e granuloso);
    // da zoom ~11 sparisce e torna la foto vera, utile per fondali e secche
    {
      id: "sea-fill",
      type: "fill",
      source: "openfreemap",
      "source-layer": "water",
      paint: { "fill-color": SEA_FILL, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 9.5, 1, 11.5, 0] },
    },
    { id: "coast", type: "raster", source: "coast", minzoom: COAST_MIN_ZOOM - 0.5 },
    {
      id: BASEMAP_LABELS_LAYER,
      type: "symbol",
      source: "openfreemap",
      "source-layer": "place",
      filter: ["all", ["in", ["get", "class"], ["literal", ["city", "town"]]], LABEL_AREA],
      layout: {
        "text-field": NAME,
        "text-font": ["Noto Sans Bold"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 6, 11, 10, 14],
        "text-max-width": 8,
      },
      paint: { "text-color": "#f4f7f9", ...HALO },
    },
    // fuori dalla Sardegna solo le città, per orientarsi nell'area larga delle macchie
    {
      id: "labels-far",
      type: "symbol",
      source: "openfreemap",
      "source-layer": "place",
      filter: ["all", ["==", ["get", "class"], "city"], ["!", LABEL_AREA]],
      layout: {
        "text-field": NAME,
        "text-font": ["Noto Sans Regular"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 5, 10, 10, 13],
        "text-max-width": 8,
      },
      paint: { "text-color": "#dbe6ec", ...HALO },
    },
    {
      id: "labels-villages",
      type: "symbol",
      source: "openfreemap",
      "source-layer": "place",
      minzoom: 10,
      filter: ["all", ["in", ["get", "class"], ["literal", ["village", "hamlet", "suburb"]]], LABEL_AREA],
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
