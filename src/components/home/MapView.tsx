"use client";

import { useEffect, useMemo, useRef } from "react";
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
import type { HomeSpot, HomeZone } from "@/lib/home/useHomeData";
import type { TemperaturePoint } from "@/lib/home/useTemperaturePoints";
import type { RiskColor } from "@/lib/supabase/enums";
import { waveIntensityColor, type WaveIntensityColor } from "@/lib/engine/waveIntensity";
import type { WindIntensityColor } from "@/lib/engine/windIntensity";
import {
  imagePixel,
  renderSkyPixels,
  renderWindPixels,
  SKY_IMAGE_COORDINATES,
  windArrowFeatures,
  type WeatherGrid,
} from "@/lib/home/weatherGrid";
import {
  arrowSites,
  coastTouchTester,
  landTester,
  renderWavePixels,
  WAVE_ARROW_LEVELS,
  waveArrowFeatures,
  type Coastline,
  type WaveGrid,
} from "@/lib/home/waveLayer";
import { DATA_CREDITS_HTML } from "@/lib/home/credits";

const SARDEGNA_CENTER: [number, number] = [9.0, 40.05];
const SARDEGNA_ZOOM = 6.6;
/** Sotto questo zoom gli spot "nascosti" restano invisibili (rivelati solo zoomando sulla loro costa). */
const SECRET_SPOT_MIN_ZOOM = 11;
/**
 * Sotto questo zoom i marker zona spariscono del tutto, invece di continuare
 * a spostarsi/riavvicinarsi tra loro: chi zooma out così tanto non è più
 * interessato al vento attuale su un tratto di costa specifico (scelta
 * dell'utente, alternativa più semplice del tentare di "posizionarle bene" a
 * ogni zoom). Alzata da 5.5: a quella soglia si vedeva ancora troppo
 * movimento dei marker prima che sparissero (segnalato dall'utente) — ora
 * spariscono prima, più vicino allo zoom di apertura dell'app (6.6).
 */
const ZONE_MIN_ZOOM = 6.1;
/** Sotto questo zoom i badge temperatura spariscono del tutto — visibili solo
 *  avvicinandosi a un tratto di costa specifico, non già alla vista "isola
 *  intera" come le zone kayak (ZONE_MIN_ZOOM, molto più basso). Abbassata da
 *  10: restavano visibili per troppo poco zoom-out prima di sparire
 *  (richiesta esplicita dell'utente, "falle sparire da un po' più lontano"). */
const TEMPERATURE_MIN_ZOOM = 8.5;

const SATELLITE_ATTRIBUTION = "Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community";

/** Semaforo intensità vento — allineato ai token in globals.css. */
const RISK_COLOR: Record<RiskColor, string> = {
  verde: "#22c55e",
  giallo: "#fbbf24",
  rosso: "#f4586a",
};
/** Cerchi vento: semaforo, col verde diviso in due come le onde (calma/brezza). */
const WIND_INTENSITY_COLOR: Record<WindIntensityColor, string> = {
  "verde-chiaro": "#86efac",
  verde: "#16a34a",
  giallo: RISK_COLOR.giallo,
  rosso: RISK_COLOR.rosso,
};

const SURFACE = "#0a1e2e";
const NO_DATA = "#24536f";
/** Scala onda in stile Windy (vedi waveIntensity.ts) — colori DEDICATI, mai
 *  il semaforo verde/giallo/rosso: quella scala non è il giudizio di rischio
 *  completo per sport, solo un colpo d'occhio d'intensità, e i colori devono
 *  restare visivamente distinti apposta per non essere scambiati per l'uno o
 *  l'altro. Il rosso riusa comunque l'hex del semaforo all'estremità alta
 *  (coerenza visiva, stessa richiesta fatta per i badge temperatura). */
const WAVE_INTENSITY_COLOR: Record<WaveIntensityColor, string> = {
  "verde-chiaro": "#86efac",
  verde: "#16a34a",
  blu: "#3b82f6",
  "viola-chiaro": "#a78bfa",
  "viola-scuro": "#7c3aed",
  rosso: "#f4586a",
};
/** Blu ghiaccio, solo per i badge temperatura — sotto i 10°C, fascia che il
 *  semaforo rischio (verde/giallo/rosso) non copre. */
const ICE_BLUE = "#7dd3fc";
/** Giallo dedicato alla fascia 20-30° dei badge temperatura — volutamente
 *  diverso dal giallo del semaforo rischio (RISK_COLOR.giallo): quello è un
 *  avviso, questo è solo un dato descrittivo, non devono sembrare la stessa
 *  cosa (richiesta esplicita dell'utente). Più dorato/caldo, non ambra. */
const TEMPERATURE_YELLOW = "#eab308";

/**
 * Scala colore per i badge temperatura (acqua o aria, stesse fasce per
 * entrambi) — fasce scelte dall'utente (≤10° / 10-20° / 20-30° / >30°), non
 * un giudizio di sicurezza: verde e rosso riusano gli hex del semaforo
 * rischio, ma il giallo ha una tonalità propria (vedi TEMPERATURE_YELLOW)
 * per non confondersi con un avviso.
 */
function temperatureColor(tempC: number | null): string {
  if (tempC === null) return NO_DATA;
  if (tempC <= 10) return ICE_BLUE;
  if (tempC <= 20) return RISK_COLOR.verde;
  if (tempC <= 30) return TEMPERATURE_YELLOW;
  return RISK_COLOR.rosso;
}

/** "sky" = livello a macchie nuvole/pioggia al posto dei marker zona. */
export type ZoneMode = "wind" | "wave" | "sky";

/** Vento e onde come livelli a macchie (colore + frecce) da vicino, invece
 *  delle icone lungo la costa. Prova: false per tornare subito alle icone. */
const WIND_AS_FIELD_LAYER = true;
const WAVE_AS_FIELD_LAYER = true;

const GRID_SOURCE_ID = "grid-source";
const GRID_LAYER_ID = "grid-layer";
/** Frecce vento: rade da lontano, più fitte (interpolate) da vicino. Le
 *  onde hanno i loro livelli (WAVE_ARROW_LEVELS in waveLayer.ts). */
const WIND_ARROW_LEVELS = [
  { stepDeg: 0.3, minzoom: 7.5, maxzoom: 9 },
  { stepDeg: 0.1, minzoom: 9, maxzoom: 24 },
];
/** Id dei layer frecce (uno per livello di densità, al massimo 4). */
const ARROW_LAYER_IDS = ["field-arrows-0", "field-arrows-1", "field-arrows-2", "field-arrows-3"];
const WIND_ARROW_IMAGE = "wind-arrow";
const WAVE_ARROW_IMAGE = "wave-arrow";
/** Larghezza dell'immagine onde DOPO la maschera: alta apposta, così il
 *  bordo sulla costa resta nitido anche da vicino (~200 m per pixel). */
const WAVE_MASK_WIDTH = 1400;
const OSM_ATTRIBUTION = "© OpenStreetMap contributors";
/** Onde: tela passata direttamente alla mappa (source "canvas"). */
const WAVE_CANVAS_SOURCE_ID = "wave-canvas-source";
const WAVE_CANVAS_LAYER_ID = "wave-canvas-layer";
/** Larghezza in pixel dell'immagine del livello: bassa apposta, la mappa
 *  la ingrandisce e il risultato è la macchia morbida stile Windy. */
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

/** Contorno della terra in pixel della tela onde (anelli della costa vera). */
function landPath(coast: Coastline, width: number, height: number): Path2D {
  const path = new Path2D();
  for (const ring of coast.rings) {
    ring.forEach(([lng, lat], i) => {
      const [x, y] = imagePixel(lng, lat, width, height);
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    });
    path.closePath();
  }
  return path;
}

/** Quanto spostare il marker zona al largo, in pixel schermo: a zoom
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

/**
 * Punti del campo vento/onde, scelti a mano uno per uno lungo la costa VERA
 * di ciascuna zona (nessun dataset di coastline nel progetto): [lat, lng
 * del punto sulla costa, rotta bussola "al largo" da lì, km extra oltre la
 * spinta standard]. Espliciti (non campionati da una spezzata) perché
 * l'utente rifinisce le singole iconcine ("togli quella vicino alla
 * Maddalena", "sposta più al largo quella di Villasimius"): con punti
 * nominati ogni ritocco è locale e non ne sposta altre. La rotta al largo
 * è quella giusta punto per punto, mai un bearing medio di zona (su una
 * costa curva o in un golfo porterebbe a terra: vedi Golfo di Olbia).
 * Chiave = HomeZone.slug delle 4 zone cardinali.
 */
type FieldPoint = [lat: number, lng: number, offshoreBearingDeg: number, extraKm?: number];
const ZONE_FIELD_POINTS: Record<string, FieldPoint[]> = {
  nord: [
    [40.567, 8.167, 284], // Capo Caccia
    [40.685, 8.206, 284], // Porto Ferro
    [40.806, 8.215, 273],
    [40.927, 8.224, 273], // Stintino
    [40.867, 8.461, 334], // Porto Torres (una sola, prima ce n'erano due sovrapposte)
    [40.906, 8.611, 352],
    // niente iconcina a Castelsardo: a zoom 7.5-8 toccava sia la vicina a
    // ovest sia Isola Rossa (sovrapposizioni misurate)
    [41.006, 8.894, 314], // Isola Rossa
    [41.094, 9.005, 314, 5], // +5 km: non coprire il badge temperatura Isola Rossa (zoom 8.5)
    [41.181, 9.118, 315],
    [41.219, 9.245, 22], // Santa Teresa (niente più iconcina alla Maddalena)
    [41.127, 9.54, 65], // Costa Smeralda
    [41.017, 9.609, 65], // Golfo Aranci
    [40.9, 9.65, 77, 8], // Porto San Paolo / imboccatura Golfo di Olbia
    [40.71, 9.72, 88], // Budoni
    [40.52, 9.78, 90], // costa sopra Cala Liberotto (Posada / Siniscola)
  ],
  est: [
    [40.38, 9.7, 116], // Orosei
    [40.161, 9.664, 79],
    [40.047, 9.693, 79],
    [39.931, 9.705, 88], // Arbatax
    [39.815, 9.693, 96],
    [39.699, 9.677, 96],
    [39.583, 9.661, 96],
    [39.469, 9.637, 108],
    [39.358, 9.591, 108],
    [39.247, 9.545, 108],
    [39.136, 9.499, 108, 5], // Villasimius
  ],
  ovest: [
    [40.558, 8.319, 242], // Alghero
    [40.451, 8.393, 242],
    [40.344, 8.467, 242], // Bosa
    [40.109, 8.484, 274, 4], // Putzu Idu
    [39.989, 8.473, 274, 10], // Putzu Idu: Mal di Ventre subito al largo, serve più distanza
    [39.9, 8.425, 270, 8], // San Salvatore (costa ovest del Sinis; Mal di Ventre vicino)
    [39.791, 8.529, 288],
    [39.676, 8.481, 288],
    [39.559, 8.443, 278], // Costa Verde
    [39.439, 8.422, 278],
    [39.32, 8.401, 278],
    [39.2, 8.38, 278], // Sulcis
  ],
  sud: [
    [39.136, 9.499, 203, 5], // Villasimius
    [39.187, 9.339, 203],
    [39.214, 9.17, 188], // Cagliari
    [39.024, 8.966, 113], // Pula
    [38.9, 8.9, 113], // Chia
    [38.866, 8.64, 180, -7], // Capo Teulada (6 km al largo)
    [38.93, 8.43, 200, -6], // Capo Sperone / Golfo di Palmas (7 km al largo)
  ],
};

/** Campo vento: tante iconcine sparse lungo la costa VERA della zona
 *  (ZONE_FIELD_POINTS) invece di un cerchio unico — richiesta esplicita
 *  dell'utente, stile Windy. Zona = un solo punto dati (nessun campo
 *  multi-punto reale): le iconcine ripetono lo stesso colore/direzione. */
/** Icona onda "creste a punta": fronti che salgono a una cresta appuntita,
 *  via via più piccoli e sfumati all'indietro. Disegnata con la
 *  propagazione verso l'ALTO: va ruotata di (direzione di provenienza +
 *  180°), come la freccia del vento. Il NUMERO di creste segue l'altezza
 *  (soglie confermate con l'utente), così nella stessa fascia colore si
 *  distinguono mare piatto, ondine e onda formata:
 *   < 0.2 m   piatto: due linee quasi dritte e sbiadite, SENZA direzione
 *   0.2–0.5   1 cresta · 0.5–1.0   2 creste · ≥ 1.0   3 creste */
const WAVE_CRESTS = [
  `<path d="M8 22 C14 22 18 18 21 13 C22.5 10.5 25.5 10.5 27 13 C30 18 34 22 40 22"/>`,
  `<path d="M12 31 C17 31 20 28 22 24.5 C23 22.8 25 22.8 26 24.5 C28 28 31 31 36 31" opacity=".6"/>`,
  `<path d="M16 39 C19.5 39 21.5 37 22.8 35 C23.4 34 24.6 34 25.2 35 C26.5 37 28.5 39 32 39" opacity=".32"/>`,
];
const WAVE_FLAT_MAX_M = 0.2;

function isFlatSea(heightM: number): boolean {
  return heightM < WAVE_FLAT_MAX_M;
}

/** Mare piatto: due linee quasi dritte e sbiadite, senza direzione. */
const WAVE_FLAT_GLYPH = `<g opacity=".55"><path d="M9 22 C15 20.5 20 23.5 26 22 C31 20.8 35 22.5 39 22"/>
      <path d="M13 30 C18 29 22 31 27 30 C31 29.2 34 30.3 36 30" opacity=".6"/></g>`;

/** Cerchio zona onde: onda che si arriccia + schiuma sotto, mai ruotata. */
const WAVE_CURL_GLYPH = `<path d="M5 34 C11 34 14 29 16 24 C19 16 25 11 32 11 C38 11 42 15 42 20 C42 24.5 38.5 27 35 26 C32 25 31 22 33 20"/>
      <path d="M5 40 C10 38 15 42 21 40 C27 38 32 42 38 40" opacity=".55"/>`;

/** Tacca a bussola sul bordo del cerchio zona (58 px), rivolta verso `rotDeg`. */
function directionNotch(color: string, rotDeg: number): string {
  return `<svg viewBox="0 0 74 74" style="position:absolute; inset:-8px; pointer-events:none;" aria-hidden="true">
      <g transform="rotate(${rotDeg} 37 37)">
        <path d="M31 8 L37 1 L43 8 Z" fill="${color}" stroke="rgba(5,18,28,.6)" stroke-width="1"/>
      </g>
    </svg>`;
}

function waveGlyph(heightM: number): string {
  if (isFlatSea(heightM)) return WAVE_FLAT_GLYPH;
  // Con meno creste il gruppo si ricentra verticalmente nell'icona.
  if (heightM < 0.5) return `<g transform="translate(0 6)">${WAVE_CRESTS[0]}</g>`;
  if (heightM < 1.0) return `<g transform="translate(0 3)">${WAVE_CRESTS[0]}${WAVE_CRESTS[1]}</g>`;
  return WAVE_CRESTS.join("");
}


/** Spinta "al largo" per ogni iconcina: fissa in KM (non in pixel schermo)
 *  apposta — un offset in pixel si riduce a pochi metri reali quando si
 *  zooma tanto, e a quel punto basta la minima imprecisione delle
 *  coordinate scelte a mano perché l'iconcina finisca sulla costa vera
 *  (segnalato dall'utente). Km reali, restano in mare a qualunque zoom, in
 *  quasi tutti i punti della costa sarda. */
const WIND_FIELD_OFFSHORE_KM = 13;
/** Sotto questo zoom il campo (disperso su tutta la costa della zona)
 *  diventa illeggibile/disordinato — si torna al vecchio marker singolo a
 *  cerchio (idea dell'utente: "altrimenti uscirebbe un patatrack"). Scelto
 *  un po' sopra lo zoom di apertura app (SARDEGNA_ZOOM=6.6): all'apertura
 *  si vede la panoramica pulita a cerchi, zoomando poco si rivela il campo. */
const WIND_FIELD_MIN_ZOOM = 7.5;
const WIND_FIELD_ICON_SIZE_PX = 38;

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
}: {
  spots: HomeSpot[];
  zones: HomeZone[];
  /** "wind" (default logico) mostra kt+direzione vento, "wave" altezza onda in metri. */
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
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  // `fixed`: true per le iconcine del campo vento (posizione lat/lng vera e
  // ferma, mai ricalcolata al pan/zoom — stabilità voluta dall'utente),
  // false per il vecchio marker singolo a cerchio (che invece segue lo
  // zoom via offshoreLngLat, comportamento consolidato).
  const zoneMarkersRef = useRef<{ marker: Marker; zone: HomeZone; fixed: boolean }[]>([]);
  const spotMarkersRef = useRef<{ marker: Marker; visibility: HomeSpot["visibility"] }[]>([]);
  const temperatureMarkersRef = useRef<Marker[]>([]);
  const onSpotClickRef = useRef(onSpotClick);
  useEffect(() => {
    onSpotClickRef.current = onSpotClick;
  }, [onSpotClick]);

  // Init mappa una sola volta.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      // Immagini satellitari (stile "Google Maps satellite") invece di uno
      // stile vettoriale: per un'app marina il tratto di costa reale, gli
      // scogli e i bagnasciuga dicono più cose utili di una mappa stradale.
      // L'overlay di etichette sopra ci mette i toponimi che la sola foto
      // non ha.
      style: {
        version: 8,
        sources: {
          satellite: {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            maxzoom: 19,
            attribution: SATELLITE_ATTRIBUTION,
          },
          labels: {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            maxzoom: 19,
          },
        },
        layers: [
          { id: "satellite", type: "raster", source: "satellite" },
          { id: "labels", type: "raster", source: "labels" },
        ],
      },
      center: SARDEGNA_CENTER,
      zoom: SARDEGNA_ZOOM,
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
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    // MapLibre apre da solo il testo dell'attribuzione la prima volta che ha
    // qualcosa da mostrare (compliance verso il fornitore dati, non un
    // bug) — su schermi stretti quel testo esteso va a sbattere contro la
    // pillola dell'ora, ancorata al centro proprio sopra (segnalato
    // dall'utente). Si richiude solo quella primissima apertura automatica,
    // una volta sola: un tap successivo dell'utente sul bottone "i" resta
    // libero di aprirla (l'observer si disconnette subito dopo).
    const attribEl = containerRef.current?.querySelector<HTMLElement>(".maplibregl-ctrl-attrib");
    if (attribEl) {
      const closeFirstAutoOpen = new MutationObserver(() => {
        attribEl.removeAttribute("open");
        closeFirstAutoOpen.disconnect();
      });
      closeFirstAutoOpen.observe(attribEl, { attributes: true, attributeFilter: ["open"] });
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

    // Il marker singolo a cerchio si aggiorna a ogni pan/zoom: la sua
    // posizione "al largo" dipende dalla proiezione corrente (vedi
    // offshoreLngLat), quindi non è un punto fisso calcolato una volta
    // sola. Le iconcine del campo vento invece SONO ferme (lat/lng vera,
    // mai ricalcolata) — solo la visibilità sotto ZONE_MIN_ZOOM le
    // riguarda entrambe.
    const updateZoneMarkers = () => {
      const visible = map.getZoom() >= ZONE_MIN_ZOOM;
      for (const { marker, zone, fixed } of zoneMarkersRef.current) {
        // "flex" esplicito, non "" — "" cancella la sola proprietà display
        // dall'inline style impostato via cssText e ricade sul default del
        // browser (block), rompendo il centraggio di numero+unità dentro
        // il cerchio (il testo "si decentrava" a ogni pan/zoom, segnalato
        // dall'utente).
        marker.getElement().style.display = visible ? "flex" : "none";
        if (visible && !fixed) marker.setLngLat(offshoreLngLat(map, zone));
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

  // Marker zone: visibili insieme agli spot (niente più selettore sport, la
  // mappa mostra subito tutto) fino a ZONE_MIN_ZOOM — sotto spariscono (vedi
  // updateZoneMarkers). `zoneMode` sceglie cosa si vede:
  //  - zoom ≥ WIND_FIELD_MIN_ZOOM (vento E onde): CAMPO di iconcine in UNA
  //    sola fila ordinata lungo la costa, senza cerchio né numero — stile
  //    Windy. Zona = un solo punto dati (nessun campo multi-punto reale):
  //    le iconcine ripetono lo stesso colore/direzione. Vento = freccia
  //    doppia, onde = doppia linea di swell.
  //  - zoom < WIND_FIELD_MIN_ZOOM: il marker singolo a cerchio con icona +
  //    numero — il campo sparso su tutta l'isola a zoom molto basso è
  //    illeggibile/disordinato (segnalato dall'utente, "patatrack"),
  //    quindi sotto soglia si torna al cerchio già collaudato.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const buildFieldMarkers = (zone: HomeZone, isWind: boolean) => {
      const hasData = isWind ? zone.windSpeedKt !== null : zone.waveHeightM !== null;
      const points = ZONE_FIELD_POINTS[zone.slug];
      if (!hasData || !points) return [];

      // Vento: semaforo di rischio. Onda: scala Windy a 5 colori (mai il
      // semaforo, vedi waveIntensity.ts).
      const color = isWind
        ? WIND_INTENSITY_COLOR[zone.windColor!]
        : WAVE_INTENSITY_COLOR[waveIntensityColor(zone.waveHeightM!)];
      const directionDeg = isWind ? zone.windDirectionDeg : zone.waveDirectionDeg;
      // Mare piatto: nessuna direzione da mostrare, l'icona resta dritta.
      const rotation =
        directionDeg === null || (!isWind && isFlatSea(zone.waveHeightM!))
          ? 0
          : (directionDeg + 180) % 360;
      const intensityRatio = isWind
        ? Math.min(1, zone.windSpeedKt! / 30)
        : Math.min(1, zone.waveHeightM! / 4);
      const pulseDurationSec = 3.2 - intensityRatio * 2.3;

      return points.map(([lat, lng, offshoreBearing, extraKm = 0]) => {
        const [lngOff, latOff] = destinationPoint(
          lat,
          lng,
          offshoreBearing,
          WIND_FIELD_OFFSHORE_KM + extraKm,
        );

        // L'animazione di pulsazione anima `transform` (scale) su
        // .sp-zone-icon: DEVE stare su un div figlio, mai sull'elemento
        // radice del marker — quello lo usa MapLibre stesso per il proprio
        // `transform` di posizionamento (translate+rotate), e i due si
        // sovrascriverebbero a vicenda (bug reale: i marker finivano tutti
        // ammassati nell'angolo in alto a sinistra della mappa).
        const el = document.createElement("div");
        el.title = zone.name;
        el.style.cssText = `width: ${WIND_FIELD_ICON_SIZE_PX}px; height: ${WIND_FIELD_ICON_SIZE_PX}px;`;

        const iconBox = document.createElement("div");
        iconBox.className = "sp-zone-icon";
        iconBox.style.cssText = `width: 100%; height: 100%; --pulse-dur: ${pulseDurationSec}s;`;
        const glyph = isWind
          ? `<path d="M15 24 L24 14 L33 24" />
              <path d="M15 33 L24 23 L33 33" opacity="0.55" />`
          : waveGlyph(zone.waveHeightM!);
        iconBox.innerHTML = `<svg viewBox="0 0 48 48" width="${WIND_FIELD_ICON_SIZE_PX}" height="${WIND_FIELD_ICON_SIZE_PX}">
            <g transform="rotate(${rotation} 24 24)" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
              ${glyph}
            </g>
          </svg>`;
        el.append(iconBox);

        const marker = new Marker({ element: el }).setLngLat([lngOff, latOff]).addTo(map);

        return { marker, zone, fixed: true };
      });
    };

    const buildCircleMarker = (zone: HomeZone, isWind: boolean) => {
      const hasData = isWind ? zone.windSpeedKt !== null : zone.waveHeightM !== null;
      // Vento: semaforo di rischio (scala confermata, vedi windIntensity.ts).
      // Onda: scala Windy a 5 colori dedicata (vedi waveIntensity.ts), MAI il
      // semaforo — sono colori diversi apposta per non implicare un giudizio
      // di sicurezza che il brief non fornisce ancora per l'onda da sola.
      const color = !hasData
        ? NO_DATA
        : isWind
          ? WIND_INTENSITY_COLOR[zone.windColor!]
          : WAVE_INTENSITY_COLOR[waveIntensityColor(zone.waveHeightM!)];

      const el = document.createElement("div");
      el.title = zone.name;
      el.style.cssText = `
        width: 58px; height: 58px; border-radius: 999px;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 2px; cursor: pointer; position: relative;
        background: color-mix(in srgb, ${SURFACE} 90%, transparent);
        border: 2px solid ${color};
        box-shadow: 0 2px 12px rgb(0 0 0 / 0.45), 0 0 0 4px color-mix(in srgb, ${color} 9%, transparent);
        backdrop-filter: blur(6px);
      `;

      // Pulsazione più veloce quanto più il dato è intenso — colpo d'occhio
      // in più oltre al colore, mai l'unico canale (numero esatto sempre
      // presente sotto). Range scelto a occhio (non c'è una soglia di
      // sicurezza qui, solo un'animazione): 3.2s da fermo, 0.9s al massimo.
      const intensityRatio = !hasData
        ? 0
        : isWind
          ? Math.min(1, zone.windSpeedKt! / 30)
          : Math.min(1, zone.waveHeightM! / 4);
      const pulseDurationSec = 3.2 - intensityRatio * 2.3;

      const iconBox = document.createElement("div");
      iconBox.className = "sp-zone-icon";
      iconBox.style.cssText = `width: 30px; height: 30px; --pulse-dur: ${pulseDurationSec}s;`;

      if (isWind) {
        const rotation = zone.windDirectionDeg !== null ? (zone.windDirectionDeg + 180) % 360 : 0;
        iconBox.innerHTML = `<svg viewBox="0 0 48 48" width="30" height="30">
            <g transform="rotate(${rotation} 24 24)" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M15 24 L24 14 L33 24" />
              <path d="M15 33 L24 23 L33 33" opacity="0.55" />
            </g>
          </svg>`;
      } else {
        // Onda che si frange, sempre dritta; la direzione la dà la tacca
        // sul bordo (così non si confonde coi fronti ruotati della mappa).
        const heightM = zone.waveHeightM ?? 0;
        const flat = !hasData || isFlatSea(heightM);
        iconBox.innerHTML = `<svg viewBox="0 0 48 48" width="30" height="30">
            <g fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
              ${flat ? WAVE_FLAT_GLYPH : WAVE_CURL_GLYPH}
            </g>
          </svg>`;
        if (!flat && zone.waveDirectionDeg !== null) {
          el.insertAdjacentHTML("beforeend", directionNotch(color, (zone.waveDirectionDeg + 180) % 360));
        }
      }
      el.append(iconBox);

      const readout = document.createElement("div");
      readout.style.cssText = "display: flex; flex-direction: column; align-items: center;";

      const value = document.createElement("span");
      value.textContent = !hasData
        ? "–"
        : isWind
          ? String(Math.round(zone.windSpeedKt!))
          : zone.waveHeightM!.toFixed(1);
      value.style.cssText =
        "font-size:13px; font-weight:600; line-height:1; color:#f1f7fa; font-variant-numeric:tabular-nums;";

      const unit = document.createElement("span");
      unit.textContent = isWind ? "kt" : "m";
      unit.style.cssText = "font-size:8px; line-height:1; color:#83a2b8; letter-spacing:0.04em;";

      readout.append(value, unit);
      el.append(readout);

      // Temporale all'ora scelta: fulmine in alto a destra del cerchio, in
      // entrambe le modalità (vento e mare). Solo avviso, il colore del
      // cerchio non cambia. Ambra come nella scheda spot.
      if (zone.thunder) {
        el.insertAdjacentHTML(
          "beforeend",
          `<span title="Temporale" aria-label="Temporale" style="position:absolute; top:-6px; right:-6px; width:22px; height:22px; border-radius:999px; display:flex; align-items:center; justify-content:center; background:#fbbf24; color:#0f1b24; border:2px solid ${SURFACE}; box-shadow:0 1px 6px rgb(0 0 0 / .4);">
            <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M9.2 1 3 9h4.1L6.3 15 13 6.6H8.8L9.2 1Z"/></svg>
          </span>`,
        );
      }

      if (map.getZoom() < ZONE_MIN_ZOOM) el.style.display = "none";

      const marker = new Marker({ element: el })
        .setLngLat(offshoreLngLat(map, zone))
        .addTo(map);

      return { marker, zone, fixed: false };
    };

    const showField = () => map.getZoom() >= WIND_FIELD_MIN_ZOOM;

    const rebuild = () => {
      zoneMarkersRef.current.forEach(({ marker }) => marker.remove());
      // Livelli a macchie: niente marker zona sopra (le macchie coprono già
      // tutta l'area, i marker sarebbero doppioni). Il vento però, da
      // lontano, torna ai 4 cerchi dei versanti: comodi da leggere a colpo
      // d'occhio (richiesta dell'utente), le macchie solo da vicino.
      if (
        zoneMode === "sky" ||
        (zoneMode === "wind" && WIND_AS_FIELD_LAYER && showField()) ||
        (zoneMode === "wave" && WAVE_AS_FIELD_LAYER && showField())
      ) {
        zoneMarkersRef.current = [];
        return;
      }
      const isWind = zoneMode === "wind";
      zoneMarkersRef.current = showField()
        ? zones.flatMap((zone) => buildFieldMarkers(zone, isWind))
        : zones.map((zone) => buildCircleMarker(zone, isWind));
    };

    rebuild();

    // Vento e onde passano dal campo al cerchio alla stessa soglia: va
    // ricontrollata a ogni zoom (non solo quando cambiano zone/zoneMode),
    // altrimenti si resterebbe "incastrati" nella modalità con cui si è
    // aperta la mappa.
    let wasField = showField();
    const handleZoom = () => {
      const isField = showField();
      if (isField !== wasField) {
        wasField = isField;
        rebuild();
      }
    };
    map.on("zoom", handleZoom);
    return () => {
      map.off("zoom", handleZoom);
    };
  }, [zones, zoneMode]);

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
    return WAVE_ARROW_LEVELS.map((level) => arrowSites(level, isLand, touchesCoast, spotPts, obstacles));
  }, [isLand, touchesCoast, markerKey]);
  // Quale simbolo stanno usando ora le frecce: cambiando livello vanno
  // ricreate (immagine e dimensione dipendono dal livello).
  const arrowKindRef = useRef<"wind" | "wave" | null>(null);
  // Onde: tele riusate da un'ora all'altra (niente PNG: la tela grande va
  // direttamente alla mappa come texture), l'ultima ora chiesta e il
  // fotogramma già prenotato, per disegnare solo l'ora su cui ci si ferma
  // quando si trascina lo slider.
  const waveLowCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const landPathRef = useRef<{ coast: Coastline; w: number; h: number; path: Path2D } | null>(null);
  const waveJobRef = useRef<{ grid: WaveGrid; t: number; coast: Coastline } | null>(null);
  const waveFrameRef = useRef<number | null>(null);
  // Simboli onda: si calcolano solo per il livello di densità visibile;
  // gli altri livelli si aggiornano quando lo zoom ci arriva.
  const waveArrowJobRef = useRef<{ grid: WaveGrid; t: number; sites: [number, number][][]; fresh: Set<number> } | null>(
    null,
  );

  // Livelli a macchie (nuvole/pioggia, vento, onde): un'immagine
  // interpolata dalla griglia, messa SOTTO le etichette dei luoghi (restano
  // leggibili) e sopra il satellite; per vento e onde anche le frecce.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const clearArrows = () => {
      for (const id of ARROW_LAYER_IDS) {
        if (map.getLayer(id)) map.removeLayer(id);
        if (map.getSource(id)) map.removeSource(id);
      }
      arrowKindRef.current = null;
      waveArrowJobRef.current = null;
    };
    const clearGridImage = () => {
      if (map.getLayer(GRID_LAYER_ID)) map.removeLayer(GRID_LAYER_ID);
      if (map.getSource(GRID_SOURCE_ID)) map.removeSource(GRID_SOURCE_ID);
    };
    const clearWaveCanvas = () => {
      if (waveFrameRef.current !== null) cancelAnimationFrame(waveFrameRef.current);
      waveFrameRef.current = null;
      waveJobRef.current = null;
      if (map.getLayer(WAVE_CANVAS_LAYER_ID)) map.removeLayer(WAVE_CANVAS_LAYER_ID);
      if (map.getSource(WAVE_CANVAS_SOURCE_ID)) map.removeSource(WAVE_CANVAS_SOURCE_ID);
    };
    const clearAll = () => {
      clearGridImage();
      clearWaveCanvas();
      clearArrows();
    };

    const showImage = (url: string, kind: "sky" | "wind") => {
      clearWaveCanvas();
      const source = map.getSource(GRID_SOURCE_ID) as ImageSource | undefined;
      if (source) {
        source.updateImage({ url, coordinates: SKY_IMAGE_COORDINATES });
      } else {
        map.addSource(GRID_SOURCE_ID, { type: "image", url, coordinates: SKY_IMAGE_COORDINATES });
        map.addLayer(
          { id: GRID_LAYER_ID, type: "raster", source: GRID_SOURCE_ID, paint: { "raster-fade-duration": 0 } },
          "labels",
        );
      }
      // Vento a macchie solo da vicino (da lontano ci sono i cerchi dei
      // versanti); nuvole a ogni zoom.
      map.setLayerZoomRange(GRID_LAYER_ID, kind === "sky" ? 0 : WIND_FIELD_MIN_ZOOM, 24);
    };

    /** Crea (vuoti) i layer frecce del livello scelto, se mancano. */
    const ensureArrowLayers = (kind: "wind" | "wave", levels: { minzoom: number; maxzoom: number }[]) => {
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
      const image: ExpressionSpecification | string =
        kind === "wind"
          ? WIND_ARROW_IMAGE
          : ["step", ["get", "h"], waveArrowImageId(1), 0.5, waveArrowImageId(2), 1.0, waveArrowImageId(3)];
      levels.forEach(({ minzoom, maxzoom }, i) => {
        const id = ARROW_LAYER_IDS[i];
        if (map.getSource(id)) return;
        map.addSource(id, {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
          // la costa della maschera onde viene da OpenStreetMap (ODbL)
          ...(kind === "wave" ? { attribution: OSM_ATTRIBUTION } : {}),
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
      arrowKindRef.current = kind;
    };
    const setArrows = (i: number, fc: GeoJSON.FeatureCollection) =>
      (map.getSource(ARROW_LAYER_IDS[i]) as GeoJSONSource | undefined)?.setData(fc);

    /** Aggiorna i simboli onda del solo livello visibile, se non già fatto per quest'ora. */
    const refreshWaveArrows = () => {
      const job = waveArrowJobRef.current;
      if (!job) return;
      const z = map.getZoom();
      const i = WAVE_ARROW_LEVELS.findIndex((l) => z >= l.minzoom && z < l.maxzoom);
      if (i < 0 || job.fresh.has(i)) return;
      setArrows(i, waveArrowFeatures(job.grid, job.t, job.sites[i]));
      job.fresh.add(i);
    };

    /** Disegna l'ultima ora chiesta delle onde (una sola volta per fotogramma). */
    const drawWaveFrame = () => {
      waveFrameRef.current = null;
      const job = waveJobRef.current;
      if (!job || mapRef.current !== map) return;
      const { data, height } = renderWavePixels(job.grid, job.t, GRID_IMAGE_WIDTH);
      // Macchie calcolate a bassa risoluzione (morbide), poi ingrandite su
      // una tela grande dove la terra viene ritagliata: bordo sulla riva
      // nitido anche da vicino, senza calcolare ogni pixel ad alta risoluzione.
      const low = (waveLowCanvasRef.current ??= document.createElement("canvas"));
      low.width = GRID_IMAGE_WIDTH;
      low.height = height;
      low.getContext("2d")!.putImageData(new ImageData(data, GRID_IMAGE_WIDTH, height), 0, 0);

      const hiH = Math.round((WAVE_MASK_WIDTH * height) / GRID_IMAGE_WIDTH);
      const hi = (waveCanvasRef.current ??= document.createElement("canvas"));
      if (hi.width !== WAVE_MASK_WIDTH || hi.height !== hiH) {
        hi.width = WAVE_MASK_WIDTH;
        hi.height = hiH;
      }
      const g = hi.getContext("2d")!;
      g.clearRect(0, 0, WAVE_MASK_WIDTH, hiH);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      g.drawImage(low, 0, 0, WAVE_MASK_WIDTH, hiH);
      // Il contorno della terra non cambia con l'ora: tracciato una volta.
      let land = landPathRef.current;
      if (!land || land.coast !== job.coast || land.w !== WAVE_MASK_WIDTH || land.h !== hiH) {
        land = { coast: job.coast, w: WAVE_MASK_WIDTH, h: hiH, path: landPath(job.coast, WAVE_MASK_WIDTH, hiH) };
        landPathRef.current = land;
      }
      g.save();
      g.globalCompositeOperation = "destination-out";
      g.fill(land.path);
      g.restore();

      const source = map.getSource(WAVE_CANVAS_SOURCE_ID) as CanvasSource | undefined;
      if (source) {
        // play() + pause(): la mappa rilegge la tela una volta sola (nessuna
        // codifica/decodifica PNG, nessun aggiornamento continuo).
        source.play();
        source.pause();
      } else {
        map.addSource(WAVE_CANVAS_SOURCE_ID, {
          type: "canvas",
          canvas: hi,
          coordinates: SKY_IMAGE_COORDINATES,
          animate: false,
        });
        map.addLayer(
          {
            id: WAVE_CANVAS_LAYER_ID,
            type: "raster",
            source: WAVE_CANVAS_SOURCE_ID,
            minzoom: WIND_FIELD_MIN_ZOOM,
            paint: { "raster-fade-duration": 0 },
          },
          "labels",
        );
      }
    };

    const toCanvas = (data: Uint8ClampedArray<ArrayBuffer>, height: number) => {
      const canvas = document.createElement("canvas");
      canvas.width = GRID_IMAGE_WIDTH;
      canvas.height = height;
      canvas.getContext("2d")!.putImageData(new ImageData(data, GRID_IMAGE_WIDTH, height), 0, 0);
      return canvas;
    };

    const apply = () => {
      const kind =
        zoneMode === "sky"
          ? "sky"
          : zoneMode === "wind" && WIND_AS_FIELD_LAYER
            ? "wind"
            : zoneMode === "wave" && WAVE_AS_FIELD_LAYER
              ? "wave"
              : null;

      if (kind === "sky" || kind === "wind") {
        const t = weatherGrid ? weatherGrid.times.indexOf(gridHour) : -1;
        if (!weatherGrid || t < 0) return clearAll();
        const { data, height } =
          kind === "sky"
            ? renderSkyPixels(weatherGrid, t, GRID_IMAGE_WIDTH)
            : renderWindPixels(weatherGrid, t, GRID_IMAGE_WIDTH);
        showImage(toCanvas(data, height).toDataURL(), kind);
        if (kind === "wind") {
          ensureArrowLayers("wind", WIND_ARROW_LEVELS);
          WIND_ARROW_LEVELS.forEach((l, i) => setArrows(i, windArrowFeatures(weatherGrid, t, l.stepDeg)));
        } else clearArrows();
        return;
      }

      if (kind === "wave") {
        const t = waveGrid ? waveGrid.times.indexOf(gridHour) : -1;
        if (!waveGrid || !coastline || !waveSites || t < 0) return clearAll();
        clearGridImage();
        // Trascinando lo slider arrivano molte ore di fila: si disegna solo
        // l'ultima, al prossimo fotogramma, saltando quelle intermedie.
        waveJobRef.current = { grid: waveGrid, t, coast: coastline };
        if (waveFrameRef.current === null) waveFrameRef.current = requestAnimationFrame(drawWaveFrame);
        ensureArrowLayers("wave", WAVE_ARROW_LEVELS);
        waveArrowJobRef.current = { grid: waveGrid, t, sites: waveSites, fresh: new Set() };
        refreshWaveArrows();
        return;
      }

      clearAll();
    };

    if (map.isStyleLoaded()) apply();
    else map.once("load", apply);
    map.on("zoom", refreshWaveArrows);
    return () => {
      map.off("load", apply);
      map.off("zoom", refreshWaveArrows);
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
      el.title = spot.name;
      // Anello nel colore della superficie (mark spec dataviz): il punto resta
      // leggibile anche quando due spot vicini si sovrappongono.
      el.style.cssText = `
        width: 14px; height: 14px; border-radius: 999px; cursor: pointer;
        background: #2fbedc;
        border: 2px solid ${SURFACE};
        box-shadow: 0 0 0 1px color-mix(in srgb, #7de4f5 55%, transparent),
                    0 0 10px color-mix(in srgb, #2fbedc 55%, transparent);
      `;
      el.style.display = spot.visibility === "nascosto" ? "none" : "";
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onSpotClickRef.current(spot);
      });

      const marker = new Marker({ element: el }).setLngLat([spot.lng, spot.lat]).addTo(map);

      return { marker, visibility: spot.visibility };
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
      const color = temperatureColor(point.temperatureC);
      const el = document.createElement("div");
      el.title = point.name;
      el.style.cssText = `
        display: flex; align-items: center; gap: 4px;
        padding: 3px 9px 3px 6px; border-radius: 999px;
        cursor: default;
        background: color-mix(in srgb, ${SURFACE} 90%, transparent);
        border: 1.5px solid ${color};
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
      value.textContent = point.temperatureC !== null ? `${point.temperatureC.toFixed(1)}°` : "–";
      value.style.cssText =
        "font-size:11px; font-weight:600; line-height:1; color:#f1f7fa; font-variant-numeric:tabular-nums;";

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
  return <div ref={containerRef} className="w-full h-full" />;
}
