"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  type CanvasSource,
  type ExpressionSpecification,
  type GeoJSONSource,
  type ImageSource,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { MapSkeleton } from "./MapSkeleton";
import type { HomeSpot, HomeZone } from "@/lib/home/useHomeData";
import type { TemperaturePoint } from "@/lib/home/useTemperaturePoints";
import {
  imageCoordinates,
  imageHeight,
  imagePixel,
  renderCloudPixels,
  renderRainPixels,
  renderWindPixels,
  SKY_BOUNDS,
  SKY_IMAGE_COORDINATES,
  windArrowFeatures,
  type Area,
  type WeatherGrid,
} from "@/lib/home/weatherGrid";
import {
  arrowSites,
  coastTouchTester,
  landTester,
  renderFarWavePixels,
  renderWavePixels,
  WAVE_ARROW_LEVELS,
  WAVE_LABEL_LEVELS,
  waveArrowFeatures,
  type Coastline,
  type WaveGrid,
} from "@/lib/home/waveLayer";
import { DATA_CREDITS_HTML } from "@/lib/home/credits";
import { BASEMAP_STYLE, MAP_MAX_BOUNDS, MAP_MIN_ZOOM, MAP_OPEN_CENTER, MAP_OPEN_ZOOM } from "@/lib/home/basemap";
import { formatFixed, intlLocale, t } from "@/lib/i18n/t";

/** Sotto questo zoom gli spot "nascosti" restano invisibili (rivelati solo zoomando sulla loro costa). */
const SECRET_SPOT_MIN_ZOOM = 11;
/** Sotto questo zoom gli avvisi di temporale dei versanti spariscono: da così
 *  lontano i quattro versanti si ammasserebbero tra loro. */
const ZONE_MIN_ZOOM = 6.1;
/** Sotto questo zoom i badge temperatura spariscono del tutto — visibili solo
 *  avvicinandosi a un tratto di costa specifico, non già alla vista "isola
 *  intera" come le zone kayak (ZONE_MIN_ZOOM, molto più basso). Abbassata da
 *  10: restavano visibili per troppo poco zoom-out prima di sparire
 *  (richiesta esplicita dell'utente, "falle sparire da un po' più lontano"). */
const TEMPERATURE_MIN_ZOOM = 8.5;


/** Fondo fisso dei marker sopra la foto satellitare (blu notte del logo). */
const SURFACE = "#10262f";

/** Stella dentro il pallino di uno spot preferito: stesso disegno di StarIcon, nel blu del fondo sul ciano. */
const FAVORITE_STAR_SVG = `<svg width="12" height="12" viewBox="0 0 20 20" aria-hidden="true" style="position:absolute;inset:0;margin:auto"><path d="M10 2.6l2.27 4.6 5.08.74-3.68 3.58.87 5.06L10 14.2l-4.54 2.38.87-5.06L2.65 7.94l5.08-.74L10 2.6z" fill="${SURFACE}"/></svg>`;

/**
 * Pallino di uno spot: un preferito è più grande, con la stella dentro e sopra
 * agli altri. Stesso ciano per tutti: il colore dei pallini non è mai il
 * rischio, e la stella non è mai ambra (si confonderebbe col giallo).
 * Non tocca `display`, che decide la visibilità degli spot nascosti.
 */
function paintSpotMarker(el: HTMLElement, favorite: boolean) {
  const size = favorite ? 22 : 14;
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  el.style.zIndex = favorite ? "1" : "";
  el.innerHTML = favorite ? FAVORITE_STAR_SVG : "";
}
/** Spot archiviato (0032), visibile solo all'admin: lilla, fuori dal semaforo e dalle scale. */
const ARCHIVED_SPOT = "#b9a3ea";
/** Dato mancante: grigio ardesia, fuori da ogni scala e dal semaforo. */
const NO_DATA = "#6b7f88";
/** Badge temperatura (acqua e aria) NEUTRI (design S1, 06/11, decisione
 *  dell'autore): conta il numero, nessun colore di fascia. Prima le fasce
 *  riusavano il verde e il rosso del semaforo, e un'acqua a 31 °C sembrava
 *  un giudizio di rischio. Bordo e icona bianchi attenuati, come il testo. */
const TEMPERATURE_INK = "rgb(255 255 255 / 0.78)";

/** Livello della mappa: vento, onde oppure nuvole e pioggia. Tutti e tre "a
 *  macchie" (colore = intensità, mai rischio) a qualunque zoom: i cerchi dei
 *  versanti e le iconcine lungo la costa non ci sono più (scelta dell'autore,
 *  10/11/2026); la grandezza si legge dai numeri sopra le macchie. */
/** Livelli della mappa: vento, mare, nuvole, pioggia (quattro dal 11/11). */
export type ZoneMode = "wind" | "wave" | "cloud" | "rain";

const GRID_SOURCE_ID = "grid-source";
const GRID_LAYER_ID = "grid-layer";
type FieldLevel = { stepDeg: number; minzoom: number; maxzoom: number };
/** Frecce vento: rade da lontano, più fitte (interpolate) da vicino. Le
 *  onde hanno i loro livelli (WAVE_ARROW_LEVELS in waveLayer.ts). */
const WIND_ARROW_LEVELS: FieldLevel[] = [
  { stepDeg: 0.6, minzoom: 5, maxzoom: 7.5 },
  { stepDeg: 0.3, minzoom: 7.5, maxzoom: 9 },
  { stepDeg: 0.1, minzoom: 9, maxzoom: 24 },
];
/** Numeri della velocità (nodi) sopra le macchie: passo doppio delle frecce
 *  dello stesso zoom, così ogni numero cade in mezzo a quattro frecce. */
const WIND_LABEL_LEVELS: FieldLevel[] = [
  { stepDeg: 1.2, minzoom: 5, maxzoom: 7.5 },
  { stepDeg: 0.6, minzoom: 7.5, maxzoom: 9 },
  { stepDeg: 0.2, minzoom: 9, maxzoom: 10.5 },
];
/** Id dei layer frecce e numeri (uno per livello di densità). */
const ARROW_LAYER_IDS = ["field-arrows-0", "field-arrows-1", "field-arrows-2", "field-arrows-3", "field-arrows-4"];
const LABEL_LAYER_IDS = ["field-labels-0", "field-labels-1", "field-labels-2"];
const WIND_ARROW_IMAGE = "wind-arrow";
const WAVE_ARROW_IMAGE = "wave-arrow";
/** Larghezza dell'immagine onde DOPO la maschera: alta apposta, così il
 *  bordo sulla costa resta nitido anche da vicino (~200 m per pixel). */
const WAVE_MASK_WIDTH = 1400;
/** Larghezza dell'immagine onde LONTANA dopo la maschera: copre un'area ben
 *  più grande con un dettaglio minore (~650 m per pixel), tanto attorno alla
 *  Sardegna c'è quella vicina. */
const FAR_WAVE_MASK_WIDTH = 2048;
const COAST_ATTRIBUTION = "© OpenStreetMap contributors · Natural Earth";
/** Onde: tele passate direttamente alla mappa (source "canvas"), quella
 *  vicina (attorno alla Sardegna) sopra quella lontana. */
const WAVE_CANVAS_SOURCE_ID = "wave-canvas-source";
const WAVE_CANVAS_LAYER_ID = "wave-canvas-layer";
const FAR_WAVE_SOURCE_ID = "wave-far-canvas-source";
const FAR_WAVE_LAYER_ID = "wave-far-canvas-layer";
/** Larghezza in pixel delle immagini dell'area vicina (nuvole/pioggia e onde
 *  attorno alla Sardegna): bassa apposta, la mappa la ingrandisce e il
 *  risultato è la macchia morbida stile Windy. */
const GRID_IMAGE_WIDTH = 220;

type Stroke = { path: (g: CanvasRenderingContext2D) => void; alpha?: number };

/** Simbolo bianco con bordo scuro, rivolto a nord (ruotato dalla mappa). */
function arrowImage(strokes: Stroke[]): { width: number; height: number; data: Uint8Array } {
  const size = 48;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const [color, w] of [["rgba(5,18,28,0.55)", 8], ["rgba(255,255,255,0.95)", 4]] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    for (const { path, alpha = 1 } of strokes) {
      g.globalAlpha = alpha;
      g.beginPath();
      path(g);
      g.stroke();
    }
  }
  const { data } = g.getImageData(0, 0, size, size);
  return { width: size, height: size, data: new Uint8Array(data.buffer) };
}

/** Vento: freccia. */
const drawWindArrow = (g: CanvasRenderingContext2D) => {
  g.moveTo(24, 40);
  g.lineTo(24, 9);
  g.moveTo(15, 18);
  g.lineTo(24, 8);
  g.lineTo(33, 18);
};

/**
 * Onde: "treno d'onde" visto dall'alto — fronti curvi che avanzano verso
 * l'alto, il primo pieno e gli altri sempre più sbiaditi dietro. Quanti
 * fronti dipende dall'altezza, con le stesse soglie delle creste del cerchio
 * zona: < 0.5 m uno, < 1.0 m due, altrimenti tre.
 */
const WAVE_FRONTS = [
  { y: 16, halfW: 14, alpha: 1 },
  { y: 25, halfW: 11.5, alpha: 0.62 },
  { y: 34, halfW: 9, alpha: 0.34 },
];
function waveFrontStrokes(count: number): Stroke[] {
  // con meno fronti il gruppo si ricentra verticalmente nell'icona
  const shift = (WAVE_FRONTS.length - count) * 4.5;
  return WAVE_FRONTS.slice(0, count).map(({ y, halfW, alpha }) => ({
    alpha,
    path: (g) => {
      g.moveTo(24 - halfW, y + shift + 6);
      g.quadraticCurveTo(24, y + shift - 6, 24 + halfW, y + shift + 6);
    },
  }));
}
const waveArrowImageId = (count: number) => `${WAVE_ARROW_IMAGE}-${count}`;

/** Contorno della terra in pixel di una tela onde che copre `area` (anelli della costa vera). */
function landPath(coast: Coastline, area: Area, width: number, height: number): Path2D {
  const path = new Path2D();
  for (const ring of coast.rings) {
    ring.forEach(([lng, lat], i) => {
      const [x, y] = imagePixel(area, lng, lat, width, height);
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    });
    path.closePath();
  }
  return path;
}

/** Quanto spostare l'avviso di temporale del versante al largo, in pixel schermo: a zoom
 *  normale/ravvicinato dà la distanza "giusta" (verificata in Chrome). */
const ZONE_OFFSHORE_OFFSET_PX = 110;
/**
 * Tetto in km in linea d'aria: un offset in pixel puro esplode a zoom molto
 * basso (a zoom isola intera 110px sono già ~135km, oltre la Corsica) — qui
 * si passa al punto geografico "bearing_deg × questa distanza" non appena il
 * pixel-offset lo supererebbe, così il marker non è mai più lontano di così,
 * qualunque sia lo zoom. 35km (non 20): a zoom molto basso le 4 zone — che
 * nella realtà distano solo 100-150km l'una dall'altra — si ammassavano
 * comunque tra loro (segnalato dall'utente); un raggio più ampio le separa
 * meglio restando comunque ben lontano da altre coste (Corsica ~55-60km da
 * "nord", il vincolo più stretto).
 */
const MAX_ZONE_OFFSHORE_KM = 35;
const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}
function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/** Distanza in km in linea d'aria tra due punti (haversine). */
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const dφ = toRad(lat2 - lat1);
  const dλ = toRad(lng2 - lng1);
  const a = Math.sin(dφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(dλ / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Punto a `distanceKm` da (lat,lng) lungo la rotta bussola `bearingDeg` (formula del punto di destinazione, great-circle). */
function destinationPoint(
  lat: number,
  lng: number,
  bearingDeg: number,
  distanceKm: number,
): [number, number] {
  const δ = distanceKm / EARTH_RADIUS_KM;
  const θ = toRad(bearingDeg);
  const φ1 = toRad(lat);
  const λ1 = toRad(lng);

  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 =
    λ1 +
    Math.atan2(
      Math.sin(θ) * Math.sin(δ) * Math.cos(φ1),
      Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2),
    );

  return [toDeg(λ2), toDeg(φ2)]; // [lng, lat]
}

/**
 * Posizione "al largo" del marker zona per lo zoom corrente: la DISTANZA
 * segue il pixel-offset a schermo (stesso aspetto a ogni zoom "normale"),
 * ma passa sempre — capped o no — per `destinationPoint` con il vero
 * `bearingDeg` della zona, mai per il punto grezzo de-proiettato dai pixel.
 *
 * Prima usavano due strade diverse (punto de-proiettato sotto il tetto,
 * `destinationPoint` sopra): la distorsione di Mercator fa sì che un
 * offset in pixel non corrisponda esattamente al bearing geografico vero,
 * quindi le due strade non concordavano — proprio al cambio di modalità
 * (intorno allo zoom di apertura dell'app) il marker "saltava" (segnalato
 * dall'utente). Passando sempre per la stessa formula, con solo la
 * distanza che varia in modo continuo (min tra pixel-offset e tetto), non
 * c'è più alcun salto: la direzione è sempre quella esatta di bearingDeg.
 */
/** Tetto "al largo" per zona, dove quello generale (MAX_ZONE_OFFSHORE_KM)
 *  lascerebbe il cerchio a sfiorare la costa a zoom basso: il Sud a 35 km
 *  toccava Capo Carbonara/Pula a zoom 6.1-6.5 (misurato sul satellite). */
const ZONE_OFFSHORE_MAX_KM_BY_SLUG: Record<string, number> = { sud: 45 };

function offshoreLngLat(
  map: MapLibreMap,
  zone: { slug?: string; centerLat: number; centerLng: number; bearingDeg: number },
): [number, number] {
  const rad = toRad(zone.bearingDeg);
  const centerPx = map.project([zone.centerLng, zone.centerLat]);
  const targetPx: [number, number] = [
    centerPx.x + Math.sin(rad) * ZONE_OFFSHORE_OFFSET_PX,
    centerPx.y - Math.cos(rad) * ZONE_OFFSHORE_OFFSET_PX,
  ];
  const target = map.unproject(targetPx);

  const pixelDistanceKm = haversineKm(zone.centerLat, zone.centerLng, target.lat, target.lng);
  const maxKm = (zone.slug && ZONE_OFFSHORE_MAX_KM_BY_SLUG[zone.slug]) || MAX_ZONE_OFFSHORE_KM;
  const distanceKm = Math.min(pixelDistanceKm, maxKm);
  return destinationPoint(zone.centerLat, zone.centerLng, zone.bearingDeg, distanceKm);
}

export function MapView({
  spots,
  zones,
  zoneMode,
  temperaturePoints,
  weatherGrid,
  waveGrid,
  coastline,
  gridHour,
  userLocation,
  onSpotClick,
  favoriteSpotIds,
}: {
  spots: HomeSpot[];
  zones: HomeZone[];
  /** Livello a macchie mostrato: vento, onde oppure nuvole e pioggia. */
  zoneMode: ZoneMode;
  /** Badge "solo temperatura mare", sempre visibili (indipendenti da zoneMode). */
  temperaturePoints: TemperaturePoint[];
  /** Griglia meteo per i livelli a macchie (null finché non arriva). */
  weatherGrid: WeatherGrid | null;
  /** Griglia onde (Marine API) e costa per la maschera, solo modalità mare. */
  waveGrid: WaveGrid | null;
  coastline: Coastline | null;
  /** Ora selezionata come "YYYY-MM-DDTHH" UTC, per scegliere l'ora della griglia. */
  gridHour: string;
  userLocation: { lat: number; lng: number } | null;
  onSpotClick: (spot: HomeSpot) => void;
  /** Spot preferiti dell'utente (vuoto per l'ospite): pallino con la stella. */
  favoriteSpotIds: ReadonlySet<number>;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  // Iconcine e avvisi di temporale dei versanti: seguono lo zoom (vedi offshoreLngLat).
  const zoneMarkersRef = useRef<{ marker: Marker; zone: HomeZone }[]>([]);
  const spotMarkersRef = useRef<{ marker: Marker; spotId: number; visibility: HomeSpot["visibility"] }[]>([]);
  const favoriteSpotIdsRef = useRef(favoriteSpotIds);
  const temperatureMarkersRef = useRef<Marker[]>([]);
  const onSpotClickRef = useRef(onSpotClick);
  useEffect(() => {
    onSpotClickRef.current = onSpotClick;
  }, [onSpotClick]);

  // Browser senza WebGL (headless, accelerazione hardware spenta, telefoni vecchi):
  // il costruttore di MapLibre lancia "Failed to initialize WebGL" e, senza questo,
  // l'errore arrivava fino a global-error ("Qualcosa è andato storto"). Ora resta
  // la foto dell'isola con un messaggio, e "Spot migliori" e schede continuano a funzionare.
  const [unsupported, setUnsupported] = useState(false);

  // Init mappa una sola volta.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: containerRef.current,
        // Immagini satellitari (stile "Google Maps satellite") invece di uno
        // stile vettoriale: per un'app marina il tratto di costa reale, gli
        // scogli e i bagnasciuga dicono più cose utili di una mappa stradale.
        // L'overlay di etichette sopra ci mette i toponimi che la sola foto
        // non ha.
        // foto satellitare nostra + ortofoto costa + etichette OpenFreeMap: vedi basemap.ts
        style: BASEMAP_STYLE,
        center: MAP_OPEN_CENTER,
        zoom: MAP_OPEN_ZOOM,
        // si apre sull'isola; zoomando fuori si arriva a tutta l'area delle macchie (basemap.ts)
        minZoom: MAP_MIN_ZOOM,
        maxBounds: MAP_MAX_BOUNDS,
        // fonti dati da citare (CC BY 4.0 / dati aperti): nei crediti "i" accanto a Esri e OSM
        attributionControl: { compact: true, customAttribution: DATA_CREDITS_HTML },
        // Nord sempre in alto, niente inclinazione: frecce vento, creste onde e
        // tacche dei cerchi sono disegnate rispetto al nord, e su telefono una
        // torsione involontaria delle dita ruotava la mappa (segnalato dall'utente).
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        maxPitch: 0,
      });
    } catch {
      // Non è un bug nostro: niente Sentry (consumerebbe la quota a ogni visita così).
      // eslint-disable-next-line react-hooks/set-state-in-effect -- l'errore si scopre solo provando a creare la mappa
      setUnsupported(true);
      return;
    }
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    // MapLibre apre da solo il testo dell'attribuzione su schermi stretti
    // (≤ 640 px), e lo fa dentro il costruttore: su telefono quel testo esteso
    // va a sbattere contro la pillola dell'ora (segnalato dall'utente) e, per
    // Lighthouse, era l'elemento più grande della pagina (LCP a ~7 s). Si
    // richiude qui, subito dopo il costruttore. "Chiusa" per MapLibre vuol dire
    // senza `open` E senza la classe compact-show: così il primo tap sulla "i"
    // la apre. (Il MutationObserver di prima arrivava dopo il costruttore: non
    // vedeva l'apertura automatica e richiudeva invece il primo tap dell'utente.)
    const attribEl = containerRef.current?.querySelector<HTMLElement>(".maplibregl-ctrl-attrib.maplibregl-compact");
    if (attribEl) {
      attribEl.removeAttribute("open");
      attribEl.classList.remove("maplibregl-compact-show");
    }

    const applySecretSpotVisibility = () => {
      const zoom = map.getZoom();
      for (const { marker, visibility } of spotMarkersRef.current) {
        if (visibility === "nascosto") {
          marker.getElement().style.display = zoom >= SECRET_SPOT_MIN_ZOOM ? "" : "none";
        }
      }
    };
    map.on("zoom", applySecretSpotVisibility);
    map.on("load", applySecretSpotVisibility);

    // Le icone dei versanti si aggiornano a ogni pan/zoom: la loro posizione
    // "al largo" dipende dalla proiezione corrente (vedi offshoreLngLat).
    const updateZoneMarkers = () => {
      const visible = map.getZoom() >= ZONE_MIN_ZOOM;
      for (const { marker, zone } of zoneMarkersRef.current) {
        // "flex" esplicito, non "": "" cancellerebbe la proprietà display
        // dall'inline style e il fulmine non starebbe più al centro.
        marker.getElement().style.display = visible ? "flex" : "none";
        if (visible) marker.setLngLat(offshoreLngLat(map, zone));
      }
    };
    map.on("move", updateZoneMarkers);

    // Badge temperatura: posizione fissa (lat/lng del punto, presa così com'è
    // — niente ricalcolo a ogni pan/zoom), solo visibilità legata allo zoom —
    // "flex" esplicito per lo stesso motivo dei marker zona (mai "", rompe
    // il centraggio).
    const updateTemperatureMarkers = () => {
      const visible = map.getZoom() >= TEMPERATURE_MIN_ZOOM;
      for (const marker of temperatureMarkersRef.current) {
        marker.getElement().style.display = visible ? "flex" : "none";
      }
    };
    map.on("move", updateTemperatureMarkers);

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Centra sulla posizione utente quando disponibile.
  useEffect(() => {
    if (!userLocation || !mapRef.current) return;
    mapRef.current.flyTo({ center: [userLocation.lng, userLocation.lat], zoom: 10 });
  }, [userLocation]);

  // Versanti: sulla mappa resta solo l'AVVISO DI TEMPORALE all'ora scelta (fulmine
  // ambra al largo del versante), in tutti i livelli. Solo avviso: non cambia
  // semafori né colori. Le iconcine di vento e mare per versante (S3, 11/11) sono
  // state tolte il 15/11 su richiesta dell'autore: non erano omogenee con la mappa.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    zoneMarkersRef.current.forEach(({ marker }) => marker.remove());
    zoneMarkersRef.current = zones.flatMap((zone) => {
      if (!zone.thunder) return [];

      const el = document.createElement("div");
      el.setAttribute("role", "img");
      el.title = `${zone.name}: ${t("thunder.what")}`;
      el.style.cssText = `
        display: flex; pointer-events: none;
        width: 26px; height: 26px; border-radius: 999px;
        align-items: center; justify-content: center;
        background: var(--color-risk-amber); color: var(--color-on-risk);
        border: 2px solid ${SURFACE}; box-shadow: 0 1px 6px rgb(0 0 0 / .4);
      `;
      el.innerHTML = `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M9.2 1 3 9h4.1L6.3 15 13 6.6H8.8L9.2 1Z"/></svg>`;
      el.setAttribute("aria-label", el.title);
      if (map.getZoom() < ZONE_MIN_ZOOM) el.style.display = "none";
      const marker = new Marker({ element: el }).setLngLat(offshoreLngLat(map, zone)).addTo(map);
      return [{ marker, zone }];
    });
  }, [zones]);

  const isLand = useMemo(() => (coastline ? landTester(coastline) : null), [coastline]);
  // Posizioni valide dei simboli onda (in mare, senza toccare la costa né
  // coprire spot e badge temperatura): dipendono solo da costa e marker,
  // non dall'ora — calcolate una volta, poi riusate a ogni ora.
  const markerKey = JSON.stringify([
    spots.map((s) => [s.lng, s.lat]),
    temperaturePoints.map((p) => [p.lng, p.lat]),
  ]);
  const touchesCoast = useMemo(() => (coastline ? coastTouchTester(coastline) : null), [coastline]);
  const waveSites = useMemo(() => {
    if (!isLand || !touchesCoast) return null;
    const [spotLL, tempLL] = JSON.parse(markerKey) as [number, number][][];
    const spotPts = spotLL.map(([lng, lat]) => ({ lng, lat }));
    const obstacles = [
      ...spotPts.map((p) => ({ ...p, halfWpx: 7, halfHpx: 7 })),
      ...tempLL.map(([lng, lat]) => ({ lng, lat, halfWpx: 30, halfHpx: 11 })),
    ];
    const sitesOf = (levels: typeof WAVE_ARROW_LEVELS) =>
      levels.map((level) => arrowSites(level, isLand, touchesCoast, spotPts, obstacles));
    return { arrows: sitesOf(WAVE_ARROW_LEVELS), labels: sitesOf(WAVE_LABEL_LEVELS) };
  }, [isLand, touchesCoast, markerKey]);
  // Quale simbolo stanno usando ora frecce e numeri: cambiando livello vanno
  // ricreati (immagine, dimensione e testo dipendono dal livello).
  const arrowKindRef = useRef<"wind" | "wave" | null>(null);
  // Onde: tele riusate da un'ora all'altra (niente PNG: la tela grande va
  // direttamente alla mappa come texture), l'ultima ora chiesta e il
  // fotogramma già prenotato, per disegnare solo l'ora su cui ci si ferma
  // quando si trascina lo slider. Due coppie di tele: vicina e lontana.
  const waveLowCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const farWaveLowCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const farWaveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const landPathsRef = useRef(new Map<string, { coast: Coastline; path: Path2D }>());
  const waveJobRef = useRef<{ grid: WaveGrid; t: number; coast: Coastline } | null>(null);
  const waveFrameRef = useRef<number | null>(null);
  // Frecce e numeri: si calcolano solo per il livello di densità visibile;
  // gli altri si aggiornano quando lo zoom ci arriva.
  const fieldJobRef = useRef<{
    arrowLevels: FieldLevel[];
    labelLevels: FieldLevel[];
    arrows: (i: number) => GeoJSON.FeatureCollection;
    labels: (i: number) => GeoJSON.FeatureCollection;
    fresh: Set<string>;
  } | null>(null);

  // Livelli a macchie (nuvole/pioggia, vento, onde): un'immagine
  // interpolata dalla griglia, messa SOTTO le etichette dei luoghi (restano
  // leggibili) e sopra il satellite; per vento e onde anche le frecce.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const clearArrows = () => {
      for (const id of [...ARROW_LAYER_IDS, ...LABEL_LAYER_IDS]) {
        if (map.getLayer(id)) map.removeLayer(id);
        if (map.getSource(id)) map.removeSource(id);
      }
      arrowKindRef.current = null;
      fieldJobRef.current = null;
    };
    const clearGridImage = () => {
      if (map.getLayer(GRID_LAYER_ID)) map.removeLayer(GRID_LAYER_ID);
      if (map.getSource(GRID_SOURCE_ID)) map.removeSource(GRID_SOURCE_ID);
    };
    const clearWaveCanvas = () => {
      if (waveFrameRef.current !== null) cancelAnimationFrame(waveFrameRef.current);
      waveFrameRef.current = null;
      waveJobRef.current = null;
      for (const id of [WAVE_CANVAS_LAYER_ID, FAR_WAVE_LAYER_ID]) if (map.getLayer(id)) map.removeLayer(id);
      for (const id of [WAVE_CANVAS_SOURCE_ID, FAR_WAVE_SOURCE_ID]) if (map.getSource(id)) map.removeSource(id);
    };
    const clearAll = () => {
      clearGridImage();
      clearWaveCanvas();
      clearArrows();
    };

    const showImage = (url: string, coordinates: ReturnType<typeof imageCoordinates>) => {
      clearWaveCanvas();
      const source = map.getSource(GRID_SOURCE_ID) as ImageSource | undefined;
      if (source) {
        source.updateImage({ url, coordinates });
      } else {
        map.addSource(GRID_SOURCE_ID, { type: "image", url, coordinates });
        map.addLayer(
          { id: GRID_LAYER_ID, type: "raster", source: GRID_SOURCE_ID, paint: { "raster-fade-duration": 0 } },
          "labels",
        );
      }
    };

    /** Crea (vuoti) i layer di frecce e numeri del livello scelto, se mancano. */
    const ensureFieldLayers = (kind: "wind" | "wave", arrowLevels: FieldLevel[], labelLevels: FieldLevel[]) => {
      if (arrowKindRef.current !== kind) clearArrows();
      if (kind === "wind" && !map.hasImage(WIND_ARROW_IMAGE)) {
        map.addImage(WIND_ARROW_IMAGE, arrowImage([{ path: drawWindArrow }]), { pixelRatio: 2 });
      }
      if (kind === "wave") {
        for (const count of [1, 2, 3]) {
          const id = waveArrowImageId(count);
          if (!map.hasImage(id)) map.addImage(id, arrowImage(waveFrontStrokes(count)), { pixelRatio: 2 });
        }
      }
      const empty = { type: "FeatureCollection" as const, features: [] };
      const image: ExpressionSpecification | string =
        kind === "wind"
          ? WIND_ARROW_IMAGE
          : ["step", ["get", "h"], waveArrowImageId(1), 0.5, waveArrowImageId(2), 1.0, waveArrowImageId(3)];
      arrowLevels.forEach(({ minzoom, maxzoom }, i) => {
        const id = ARROW_LAYER_IDS[i];
        if (map.getSource(id)) return;
        map.addSource(id, {
          type: "geojson",
          data: empty,
          // la costa della maschera onde viene da OpenStreetMap (ODbL) e Natural Earth
          ...(kind === "wave" ? { attribution: COAST_ATTRIBUTION } : {}),
        });
        map.addLayer({
          id,
          type: "symbol",
          source: id,
          minzoom,
          maxzoom,
          layout: {
            "icon-image": image,
            "icon-rotate": ["get", "rot"],
            "icon-rotation-alignment": "map",
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            // più intensità = simbolo un po' più grande (colpo d'occhio in
            // più oltre al colore, mai l'unico canale)
            "icon-size":
              kind === "wind"
                ? ["interpolate", ["linear"], ["get", "kt"], 0, 0.75, 25, 1.2]
                : ["interpolate", ["linear"], ["get", "h"], 0.2, 0.75, 3, 1.2],
          },
          paint: { "icon-opacity": 0.9 },
        });
      });
      // Numeri: nodi interi per il vento, metri con un decimale per le onde,
      // scritti con la virgola o il punto della lingua. L'unità, più piccola,
      // sta accanto a ogni numero: si capisce anche senza la legenda.
      const value: ExpressionSpecification =
        kind === "wind"
          ? ["number-format", ["get", "kt"], { locale: intlLocale(), "max-fraction-digits": 0 }]
          : ["number-format", ["get", "h"], { locale: intlLocale(), "min-fraction-digits": 1, "max-fraction-digits": 1 }];
      labelLevels.forEach(({ minzoom, maxzoom }, i) => {
        const id = LABEL_LAYER_IDS[i];
        if (map.getSource(id)) return;
        map.addSource(id, { type: "geojson", data: empty });
        map.addLayer({
          id,
          type: "symbol",
          source: id,
          minzoom,
          maxzoom,
          layout: {
            "text-field": ["format", value, {}, kind === "wind" ? " kt" : " m", { "font-scale": 0.72 }],
            "text-font": ["Noto Sans Bold"],
            "text-size": 13,
            "text-allow-overlap": true,
            "text-ignore-placement": true,
          },
          paint: {
            "text-color": "#f4f7f9",
            "text-halo-color": "rgba(6, 16, 24, 0.8)",
            "text-halo-width": 1.6,
            "text-halo-blur": 0.3,
          },
        });
      });
      arrowKindRef.current = kind;
    };

    /** Aggiorna frecce e numeri del solo livello visibile, se non già fatto per quest'ora. */
    const refreshField = () => {
      const job = fieldJobRef.current;
      if (!job) return;
      const z = map.getZoom();
      const update = (levels: FieldLevel[], ids: string[], tag: string, features: (i: number) => GeoJSON.FeatureCollection) => {
        const i = levels.findIndex((l) => z >= l.minzoom && z < l.maxzoom);
        if (i < 0 || job.fresh.has(tag + i)) return;
        (map.getSource(ids[i]) as GeoJSONSource | undefined)?.setData(features(i));
        job.fresh.add(tag + i);
      };
      update(job.arrowLevels, ARROW_LAYER_IDS, "a", job.arrows);
      update(job.labelLevels, LABEL_LAYER_IDS, "n", job.labels);
    };

    /** Il contorno della terra non cambia con l'ora: tracciato una volta per tela. */
    const cachedLandPath = (coast: Coastline, area: Area, w: number, h: number) => {
      const key = `${area.lngMin},${area.latMin},${area.lngMax},${area.latMax},${w},${h}`;
      let land = landPathsRef.current.get(key);
      if (!land || land.coast !== coast) {
        land = { coast, path: landPath(coast, area, w, h) };
        landPathsRef.current.set(key, land);
      }
      return land.path;
    };

    /**
     * Macchie calcolate a bassa risoluzione (morbide), poi ingrandite su una
     * tela grande dove la terra viene ritagliata: bordo sulla riva nitido
     * anche da vicino, senza calcolare ogni pixel ad alta risoluzione.
     */
    const paintMasked = (
      lowRef: { current: HTMLCanvasElement | null },
      hiRef: { current: HTMLCanvasElement | null },
      pixels: { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number },
      area: Area,
      maskWidth: number,
      coast: Coastline,
    ) => {
      const low = (lowRef.current ??= document.createElement("canvas"));
      low.width = pixels.width;
      low.height = pixels.height;
      low.getContext("2d")!.putImageData(new ImageData(pixels.data, pixels.width, pixels.height), 0, 0);
      const hiH = imageHeight(area, maskWidth);
      const hi = (hiRef.current ??= document.createElement("canvas"));
      if (hi.width !== maskWidth || hi.height !== hiH) {
        hi.width = maskWidth;
        hi.height = hiH;
      }
      const g = hi.getContext("2d")!;
      g.clearRect(0, 0, maskWidth, hiH);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      g.drawImage(low, 0, 0, maskWidth, hiH);
      g.save();
      g.globalCompositeOperation = "destination-out";
      g.fill(cachedLandPath(coast, area, maskWidth, hiH));
      g.restore();
      return hi;
    };

    /** Mostra (o aggiorna) una tela onde sulla mappa. */
    const showWaveCanvas = (sourceId: string, layerId: string, canvas: HTMLCanvasElement, area: Area, before: string) => {
      const coordinates = imageCoordinates(area);
      const source = map.getSource(sourceId) as CanvasSource | undefined;
      if (source) {
        source.setCoordinates(coordinates);
        // play() + pause(): la mappa rilegge la tela una volta sola (nessuna
        // codifica/decodifica PNG, nessun aggiornamento continuo).
        source.play();
        source.pause();
        return;
      }
      map.addSource(sourceId, { type: "canvas", canvas, coordinates, animate: false });
      map.addLayer({ id: layerId, type: "raster", source: sourceId, paint: { "raster-fade-duration": 0 } }, before);
    };

    /** Disegna l'ultima ora chiesta delle onde (una sola volta per fotogramma). */
    const drawWaveFrame = () => {
      waveFrameRef.current = null;
      const job = waveJobRef.current;
      if (!job || mapRef.current !== map) return;
      // vicina: attorno alla Sardegna, maschera fine
      const near = paintMasked(
        waveLowCanvasRef,
        waveCanvasRef,
        renderWavePixels(job.grid, job.t, GRID_IMAGE_WIDTH),
        SKY_BOUNDS,
        WAVE_MASK_WIDTH,
        job.coast,
      );
      showWaveCanvas(WAVE_CANVAS_SOURCE_ID, WAVE_CANVAS_LAYER_ID, near, SKY_BOUNDS, "labels");
      // lontana: tutta l'area della griglia, sotto quella vicina
      const farPixels = renderFarWavePixels(job.grid, job.t);
      const far = paintMasked(farWaveLowCanvasRef, farWaveCanvasRef, farPixels, farPixels.area, FAR_WAVE_MASK_WIDTH, job.coast);
      showWaveCanvas(FAR_WAVE_SOURCE_ID, FAR_WAVE_LAYER_ID, far, farPixels.area, WAVE_CANVAS_LAYER_ID);
    };

    const toCanvas = (pixels: { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number }) => {
      const canvas = document.createElement("canvas");
      canvas.width = pixels.width;
      canvas.height = pixels.height;
      canvas.getContext("2d")!.putImageData(new ImageData(pixels.data, pixels.width, pixels.height), 0, 0);
      return canvas;
    };

    const apply = () => {
      if (zoneMode !== "wave") {
        const t = weatherGrid ? weatherGrid.times.indexOf(gridHour) : -1;
        if (!weatherGrid || t < 0) return clearAll();
        if (zoneMode === "cloud" || zoneMode === "rain") {
          const render = zoneMode === "cloud" ? renderCloudPixels : renderRainPixels;
          showImage(toCanvas(render(weatherGrid, t, GRID_IMAGE_WIDTH)).toDataURL(), SKY_IMAGE_COORDINATES);
          clearArrows();
          return;
        }
        const wind = renderWindPixels(weatherGrid, t);
        showImage(toCanvas(wind).toDataURL(), imageCoordinates(wind.area));
        ensureFieldLayers("wind", WIND_ARROW_LEVELS, WIND_LABEL_LEVELS);
        fieldJobRef.current = {
          arrowLevels: WIND_ARROW_LEVELS,
          labelLevels: WIND_LABEL_LEVELS,
          arrows: (i) => windArrowFeatures(weatherGrid, t, WIND_ARROW_LEVELS[i].stepDeg),
          // spostati di un passo intero: in mezzo a quattro frecce, mai sopra
          labels: (i) => windArrowFeatures(weatherGrid, t, WIND_LABEL_LEVELS[i].stepDeg, 1),
          fresh: new Set(),
        };
        refreshField();
        return;
      }

      const t = waveGrid ? waveGrid.times.indexOf(gridHour) : -1;
      if (!waveGrid || !coastline || !waveSites || t < 0) return clearAll();
      clearGridImage();
      // Trascinando lo slider arrivano molte ore di fila: si disegna solo
      // l'ultima, al prossimo fotogramma, saltando quelle intermedie.
      waveJobRef.current = { grid: waveGrid, t, coast: coastline };
      if (waveFrameRef.current === null) waveFrameRef.current = requestAnimationFrame(drawWaveFrame);
      ensureFieldLayers("wave", WAVE_ARROW_LEVELS, WAVE_LABEL_LEVELS);
      fieldJobRef.current = {
        arrowLevels: WAVE_ARROW_LEVELS,
        labelLevels: WAVE_LABEL_LEVELS,
        arrows: (i) => waveArrowFeatures(waveGrid, t, waveSites.arrows[i]),
        // i numeri anche dove il mare è piatto: "0,1 m" è un'informazione
        labels: (i) => waveArrowFeatures(waveGrid, t, waveSites.labels[i], 0),
        fresh: new Set(),
      };
      refreshField();
    };

    if (map.isStyleLoaded()) apply();
    else map.once("load", apply);
    map.on("zoom", refreshField);
    return () => {
      map.off("load", apply);
      map.off("zoom", refreshField);
    };
  }, [zoneMode, weatherGrid, waveGrid, coastline, waveSites, gridHour]);

  // Marker spot surf: sempre visibili, insieme alle zone kayak.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    spotMarkersRef.current.forEach(({ marker }) => marker.remove());
    spotMarkersRef.current = [];

    spotMarkersRef.current = spots.map((spot) => {
      const el = document.createElement("div");
      el.title = spot.archived ? t("map.archivedSpot", { name: spot.name }) : spot.name;
      // Anello nel colore della superficie (mark spec dataviz): il punto resta
      // leggibile anche quando due spot vicini si sovrappongono.
      // Archiviato (lo vede solo l'admin): lilla senza alone, fuori dal semaforo e
      // dalle scale della mappa, così non si confonde con gli spot pubblici.
      const fill = spot.archived ? ARCHIVED_SPOT : "#2fbedc";
      el.style.cssText = `
        border-radius: 999px; cursor: pointer;
        background: ${fill};
        border: 2px solid ${SURFACE};
        box-shadow: ${
          spot.archived
            ? `0 0 0 1px ${SURFACE}`
            : `0 0 0 1px color-mix(in srgb, #7de4f5 55%, transparent),
                    0 0 10px color-mix(in srgb, #2fbedc 55%, transparent)`
        };
      `;
      paintSpotMarker(el, favoriteSpotIdsRef.current.has(spot.id));
      el.style.display = spot.visibility === "nascosto" ? "none" : "";
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onSpotClickRef.current(spot);
      });

      const marker = new Marker({ element: el }).setLngLat([spot.lng, spot.lat]).addTo(map);

      return { marker, spotId: spot.id, visibility: spot.visibility };
    });

    if (map.loaded()) {
      const zoom = map.getZoom();
      for (const { marker, visibility } of spotMarkersRef.current) {
        if (visibility === "nascosto") {
          marker.getElement().style.display = zoom >= SECRET_SPOT_MIN_ZOOM ? "" : "none";
        }
      }
    }
  }, [spots]);

  // Preferiti messi o tolti: si ridisegnano solo i pallini, senza ricreare i marker.
  useEffect(() => {
    favoriteSpotIdsRef.current = favoriteSpotIds;
    for (const { marker, spotId } of spotMarkersRef.current) {
      paintSpotMarker(marker.getElement(), favoriteSpotIds.has(spotId));
    }
  }, [favoriteSpotIds]);

  // Badge "solo temperatura mare": pillola con icona termometro (design
  // diverso dai cerchi vento/onde, apposta — sono punti puramente
  // informativi, non "istrumenti di zona"). Posizione presa così com'è da
  // temperature_points.lat/lng — alcuni punti stanno un po' in entroterra,
  // altri al largo, a seconda di cosa rappresentano; è il dato stesso a
  // deciderlo, non un offset calcolato qui (era così prima, ma un offset
  // fisso "sempre verso terra" non funzionava più coi punti "al largo"
  // aggiunti dopo). Visibili solo sopra TEMPERATURE_MIN_ZOOM — richiesta
  // esplicita dell'utente, compaiono solo avvicinandosi parecchio e
  // spariscono quasi subito allo zoom out, mai alla vista isola intera.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    temperatureMarkersRef.current.forEach((marker) => marker.remove());
    temperatureMarkersRef.current = temperaturePoints.map((point) => {
      const color = point.temperatureC === null ? NO_DATA : TEMPERATURE_INK;
      const el = document.createElement("div");
      el.title = point.name;
      el.style.cssText = `
        display: flex; align-items: center; gap: 4px;
        padding: 3px 9px 3px 6px; border-radius: 999px;
        cursor: default;
        background: color-mix(in srgb, ${SURFACE} 90%, transparent);
        border: 1px solid rgb(255 255 255 / 0.22);
        box-shadow: 0 2px 10px rgb(0 0 0 / 0.4);
        backdrop-filter: blur(6px);
      `;

      // Icona diversa per grandezza: goccia per l'acqua (mare), termometro
      // per l'aria — non sono la stessa cosa, l'icona lo deve dire a colpo
      // d'occhio (prima li mostravamo tutti come acqua per errore, vedi
      // useTemperaturePoints.ts).
      const icon = document.createElement("div");
      icon.innerHTML =
        point.measure === "acqua"
          ? `<svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M8 1.8s5 6.2 5 9.4a5 5 0 1 1-10 0c0-3.2 5-9.4 5-9.4Z"
                stroke="${color}" stroke-width="1.3" stroke-linejoin="round" />
            </svg>`
          : `<svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M9 9.35V3.5a1.5 1.5 0 0 0-3 0v5.85a2.5 2.5 0 1 0 3 0Z"
                stroke="${color}" stroke-width="1.3" stroke-linejoin="round" />
              <circle cx="7.5" cy="11" r="1.1" fill="${color}" />
            </svg>`;

      // Un decimale, non arrotondato al grado intero: sia acqua che aria
      // cambiano lentissimo ora per ora (~0,4-0,6°C su tutte le 72h dello
      // slider per l'acqua), Math.round() li faceva sembrare "fermi"
      // scorrendo l'ora — segnalato dall'utente, ma il dato sotto stava già
      // cambiando.
      const value = document.createElement("span");
      value.textContent = point.temperatureC !== null ? `${formatFixed(point.temperatureC)}°` : "–";
      value.style.cssText =
        "font-size:11px; font-weight:600; line-height:1; color:#f4f7f8; font-variant-numeric:tabular-nums;";

      el.append(icon, value);
      if (map.getZoom() < TEMPERATURE_MIN_ZOOM) el.style.display = "none";

      return new Marker({ element: el })
        .setLngLat([point.lng, point.lat])
        .addTo(map);
    });
  }, [temperaturePoints]);

  // w-full h-full invece di absolute+inset-0: MapLibre forza position:relative
  // sul container all'init, il che disattiva "inset" (ha effetto solo su
  // absolute/fixed) e lascia l'altezza a 0 se non è impostata esplicitamente.
  if (unsupported) return <MapSkeleton unsupported />;
  return <div ref={containerRef} className="w-full h-full" />;
}
