import type { ExpressionSpecification } from "maplibre-gl";

/**
 * Livelli "a macchie" stile Windy (nuvole/pioggia e vento): una griglia
 * regolare di punti su tutta la Sardegna (non i pochi punti zona),
 * interpolata in un'immagine sopra la mappa. La griglia la scarica il
 * server (src/app/api/grid/weather, con cache: vedi src/lib/grid/gridCache.ts),
 * mai il browser; i dati vengono dalla pipeline a dati aperti.
 */

export type Area = { latMin: number; latMax: number; lngMin: number; lngMax: number };

/** Area "vicina", attorno alla Sardegna: qui si disegnano nuvole e pioggia e
 *  la parte fine (maschera della costa a ~200 m) del livello onde. Ben più
 *  larga dell'isola: la sfumatura verso il trasparente deve avvenire in mare
 *  aperto, non sopra la costa (con i vecchi limiti a sud restava ~1 km sotto
 *  Capo Teulada e da lontano si vedeva un rettangolo grigio, segnalato
 *  dall'utente). */
export const SKY_BOUNDS: Area = { latMin: 38.1, latMax: 42.0, lngMin: 7.2, lngMax: 10.5 };
export const SKY_STEP_DEG = 0.3;
/**
 * Area LARGA di vento e onde: Mediterraneo occidentale, dalle Baleari al
 * Tirreno (scelta dell'autore, 10/11/2026, da un suo disegno: circa 0,9–15,0 °E e 37,3–42,6 °N, più il margine per la
 * sfumatura sul bordo). È SKY_BOUNDS allargata di passi interi di 0,3°: i
 * punti attorno alla Sardegna sono gli stessi di prima. 52 × 23 = 1.196 punti.
 */
export const GRID_BOUNDS: Area = { latMin: 36.6, latMax: 43.2, lngMin: 0.3, lngMax: 15.6 };
/** Centro della Sardegna: la sfumatura è un'ellisse centrata qui. */
const SKY_FADE_CENTER = { lat: 40.08, lng: 8.98 };
/** Distanza ellittica normalizzata (1 = bordo dell'area) sotto cui il
 *  livello è pieno: copre tutta la costa e le icone al largo (~0.74 nel
 *  punto più lontano, Sant'Antioco), poi sfuma dolcemente fino a 0 al bordo. */
const SKY_FADE_INNER = 0.77;

export type WeatherGrid = {
  lats: number[]; // dal basso (sud) all'alto (nord)
  lngs: number[]; // da ovest a est
  /** Ore UTC come "YYYY-MM-DDTHH" (stesso taglio di hourOffsetToTimestamp().slice(0, 13)). */
  times: string[];
  /** Per ogni ora: valori riga per riga (lat), colonna per colonna (lng). */
  cloudPct: Float32Array[];
  precipMm: Float32Array[];
  /** Vento a 10 m in nodi e direzione di PROVENIENZA (convenzione meteo); NaN = dato mancante. */
  windKt: Float32Array[];
  windDirDeg: Float32Array[];
};

function range(min: number, max: number, step: number): number[] {
  const out: number[] = [];
  for (let v = min; v <= max + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

/** Reticolo che la pipeline calcola e la mappa riceve (dal basso, da ovest). */
export const GRID_LATS = range(GRID_BOUNDS.latMin, GRID_BOUNDS.latMax, SKY_STEP_DEG);
export const GRID_LNGS = range(GRID_BOUNDS.lngMin, GRID_BOUNDS.lngMax, SKY_STEP_DEG);

/** Il punto sta nell'area (bordi compresi, con la tolleranza dei decimali)? */
export function inArea(area: Area, lat: number, lng: number): boolean {
  const e = 1e-6;
  return lat >= area.latMin - e && lat <= area.latMax + e && lng >= area.lngMin - e && lng <= area.lngMax + e;
}

/** Area coperta DAVVERO da una griglia ricevuta: si disegna solo lì dentro
 *  (una griglia vecchia, più piccola, non va stirata su un'area più grande). */
export function gridArea(grid: { lats: number[]; lngs: number[] }): Area {
  return {
    latMin: grid.lats[0],
    latMax: grid.lats[grid.lats.length - 1],
    lngMin: grid.lngs[0],
    lngMax: grid.lngs[grid.lngs.length - 1],
  };
}

/**
 * Formato compatto delle griglie da /api/grid/* (−56% dopo gzip rispetto a
 * array per ora, misurato sui dati veri): per ogni variabile i valori sono
 * interi (valore × `scale`), ordinati PUNTO per punto (la serie di ogni punto
 * è contigua) e salvati come differenza dall'ora prima. Le serie meteo
 * cambiano poco da un'ora all'altra: restano tanti numeri piccoli e ripetuti,
 * che la compressione HTTP riduce moltissimo.
 */
export function packSeries(values: Float32Array[], scale: number, missing?: number): number[] {
  const hours = values.length;
  const points = hours ? values[0].length : 0;
  const out = new Array<number>(hours * points);
  let k = 0;
  for (let i = 0; i < points; i++) {
    let prev = 0;
    for (let t = 0; t < hours; t++) {
      const v = values[t][i];
      // dato mancante: un intero fuori scala (`missing`), mai uno 0 che sembri un valore vero
      const q = missing !== undefined && Number.isNaN(v) ? missing : Math.round(v * scale);
      out[k++] = t === 0 ? q : q - prev;
      prev = q;
    }
  }
  return out;
}

export function unpackSeries(
  data: number[],
  scale: number,
  hours: number,
  points: number,
  missing?: number,
): Float32Array[] {
  const values = Array.from({ length: hours }, () => new Float32Array(points));
  let k = 0;
  for (let i = 0; i < points; i++) {
    let q = 0;
    for (let t = 0; t < hours; t++) {
      q = t === 0 ? data[k++] : q + data[k++];
      values[t][i] = q === missing ? NaN : q / scale;
    }
  }
  return values;
}

/** Ore consecutive da `t0` ("YYYY-MM-DDTHH", UTC): non serve spedirle tutte. */
export function hoursFrom(t0: string, hours: number): string[] {
  const start = Date.parse(`${t0}:00:00Z`);
  return Array.from({ length: hours }, (_, i) => new Date(start + i * 3_600_000).toISOString().slice(0, 13));
}

type GridHeader = { lats: number[]; lngs: number[]; t0: string; hours: number };

/** Griglia meteo come arriva da /api/grid/weather (vedi packSeries). */
export type WeatherGridWire = GridHeader & {
  cloudPct: number[];
  precipMm: number[];
  windKt: number[];
  windDirDeg: number[];
};

/** Precisione spedita: nuvole all'1%, pioggia a 0,1 mm, vento al nodo, direzione a 5°. */
const WEATHER_SCALE = { cloudPct: 1, precipMm: 10, windKt: 1, windDirDeg: 1 / 5 } as const;
/** Vento mancante nel formato spedito: −1 nodi non esiste (un client vecchio lo legge come calma, come prima). */
export const WIND_MISSING = -1;

export function weatherGridToWire(g: WeatherGrid): WeatherGridWire {
  return {
    lats: g.lats,
    lngs: g.lngs,
    t0: g.times[0],
    hours: g.times.length,
    cloudPct: packSeries(g.cloudPct, WEATHER_SCALE.cloudPct),
    precipMm: packSeries(g.precipMm, WEATHER_SCALE.precipMm),
    windKt: packSeries(g.windKt, WEATHER_SCALE.windKt, WIND_MISSING),
    windDirDeg: packSeries(g.windDirDeg, WEATHER_SCALE.windDirDeg),
  };
}

export function weatherGridFromWire(w: WeatherGridWire): WeatherGrid {
  const n = w.lats.length * w.lngs.length;
  const unpack = (data: number[], scale: number) => unpackSeries(data, scale, w.hours, n);
  return {
    lats: w.lats,
    lngs: w.lngs,
    times: hoursFrom(w.t0, w.hours),
    cloudPct: unpack(w.cloudPct, WEATHER_SCALE.cloudPct),
    precipMm: unpack(w.precipMm, WEATHER_SCALE.precipMm),
    windKt: unpackSeries(w.windKt, WEATHER_SCALE.windKt, w.hours, n, WIND_MISSING),
    windDirDeg: unpack(w.windDirDeg, WEATHER_SCALE.windDirDeg),
  };
}

/** Interpolazione bilineare di un valore della griglia in (lat, lng). */
export function sampleGrid(grid: Pick<WeatherGrid, "lats" | "lngs">, values: Float32Array, lat: number, lng: number): number {
  const { lats, lngs } = grid;
  // passo letto dalla griglia ricevuta, non da una costante: vale per qualunque reticolo regolare
  const fy = Math.min(Math.max((lat - lats[0]) / (lats[1] - lats[0]), 0), lats.length - 1);
  const fx = Math.min(Math.max((lng - lngs[0]) / (lngs[1] - lngs[0]), 0), lngs.length - 1);
  const y0 = Math.floor(fy);
  const x0 = Math.floor(fx);
  const y1 = Math.min(y0 + 1, lats.length - 1);
  const x1 = Math.min(x0 + 1, lngs.length - 1);
  const ty = fy - y0;
  const tx = fx - x0;
  const cols = lngs.length;
  const v = (y: number, x: number) => values[y * cols + x];
  const top = v(y0, x0) * (1 - tx) + v(y0, x1) * tx;
  const bottom = v(y1, x0) * (1 - tx) + v(y1, x1) * tx;
  return top * (1 - ty) + bottom * ty;
}

/**
 * Scala pioggia (mm/h) in toni azzurro → blu → viola → magenta, MAI
 * verde/giallo/rosso: quelli sulla mappa sono il semaforo di rischio, la
 * pioggia non è un giudizio di sicurezza e non deve sembrarlo.
 */
export const RAIN_STOPS: [mm: number, rgb: [number, number, number]][] = [
  [0.1, [155, 212, 245]],
  [1, [74, 163, 240]],
  [3, [47, 95, 224]],
  [8, [124, 58, 237]],
  [20, [217, 70, 239]],
];
/** Sotto questa soglia non si disegna pioggia (rumore del modello). */
export const RAIN_MIN_MM = 0.1;

type Rgb = [number, number, number];

/** Colore interpolato linearmente tra i gradini di una scala continua. */
function interpolateStops(stops: [number, Rgb][], v: number): Rgb {
  if (v <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [v1, c1] = stops[i];
    const [v0, c0] = stops[i - 1];
    if (v <= v1) {
      const t = (v - v0) / (v1 - v0);
      // scritto per esteso (niente .map): gira per ogni pixel delle macchie, ~200 mila volte a immagine
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * t),
        Math.round(c0[1] + (c1[1] - c0[1]) * t),
        Math.round(c0[2] + (c1[2] - c0[2]) * t),
      ];
    }
  }
  return stops[stops.length - 1][1];
}

const rainRgb = (mm: number): Rgb => interpolateStops(RAIN_STOPS, mm);

/** Velo delle nuvole: bianco, opacità massima a cielo coperto. */
export const CLOUD_RGB: Rgb = [236, 241, 246];
export const CLOUD_MAX_ALPHA = 0.62;

/**
 * Livello nuvole: velo bianco, più coperto = più opaco (0 % = trasparente).
 * Restituisce RGBA 0-255.
 */
export function cloudPixel(cloudPct: number): [number, number, number, number] {
  const a = (Math.min(Math.max(cloudPct, 0), 100) / 100) * CLOUD_MAX_ALPHA;
  return [...CLOUD_RGB, Math.round(a * 255)];
}

/**
 * Livello pioggia: colore della scala RAIN_STOPS, trasparente sotto
 * RAIN_MIN_MM; pioggia leggera un po' più trasparente, forte quasi piena.
 * Dal 11/11 nuvole e pioggia sono due livelli separati (S2 del piano).
 */
export function rainPixel(precipMm: number): [number, number, number, number] {
  if (!(precipMm >= RAIN_MIN_MM)) return [0, 0, 0, 0];
  const [r, g, b] = rainRgb(precipMm);
  const a = Math.min(0.55 + precipMm / 20, 0.85);
  return [r, g, b, Math.round(a * 255)];
}

const toRad = (d: number) => (d * Math.PI) / 180;
const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + toRad(lat) / 2));
const latFromMercY = (y: number) => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * (180 / Math.PI);

/**
 * Da [lng, lat] al pixel dell'immagine di un'area (larga `width`, alta
 * `height`): stessa proiezione di renderGridPixels (colonne lineari in
 * longitudine, righe lineari in Mercatore). Serve a disegnare la maschera
 * della costa esattamente allineata alle macchie.
 */
export function imagePixel(area: Area, lng: number, lat: number, width: number, height: number): [number, number] {
  const { latMin, latMax, lngMin, lngMax } = area;
  const yTop = mercY(latMax);
  return [
    ((lng - lngMin) / (lngMax - lngMin)) * width,
    ((yTop - mercY(lat)) / (yTop - mercY(latMin))) * height,
  ];
}

/** Altezza in pixel di un'immagine larga `width` che copre `area` senza deformarla (Mercatore). */
export function imageHeight(area: Area, width: number): number {
  return Math.round((width * (mercY(area.latMax) - mercY(area.latMin))) / toRad(area.lngMax - area.lngMin));
}

/** Pixel per grado di longitudine delle immagini a macchie: bassi apposta,
 *  la mappa le ingrandisce e il risultato è la macchia morbida (i dati hanno
 *  un punto ogni 0,3°: 40 px/° sono già 12 pixel per maglia). */
const FIELD_PX_PER_DEG = 40;
export const fieldImageWidth = (area: Area): number =>
  Math.max(64, Math.round((area.lngMax - area.lngMin) * FIELD_PX_PER_DEG));

type Rgba = [number, number, number, number];

/**
 * Immagine RGBA di un livello su `area`: `pixel(lat, lng)` dà il colore di
 * ogni punto, `fade(lat, lng)` (0–1) ne moltiplica l'opacità per sfumare il
 * bordo. Le RIGHE sono equispaziate in Mercatore (non in latitudine),
 * perché l'image source di MapLibre stira l'immagine linearmente tra i 4
 * angoli in coordinate Mercatore: così la macchia cade esattamente sopra il
 * punto giusto.
 */
export function renderGridPixels(
  area: Area,
  width: number,
  pixel: (lat: number, lng: number) => Rgba,
  fade: (lat: number, lng: number) => number,
): { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number } {
  const { latMin, latMax, lngMin, lngMax } = area;
  const yTop = mercY(latMax);
  const yBot = mercY(latMin);
  const height = imageHeight(area, width);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row++) {
    const lat = latFromMercY(yTop - ((row + 0.5) / height) * (yTop - yBot));
    for (let col = 0; col < width; col++) {
      const lng = lngMin + ((col + 0.5) / width) * (lngMax - lngMin);
      const f = fade(lat, lng);
      if (f <= 0) continue;
      const px = pixel(lat, lng);
      const i = (row * width + col) * 4;
      data[i] = px[0];
      data[i + 1] = px[1];
      data[i + 2] = px[2];
      data[i + 3] = Math.round(px[3] * f);
    }
  }
  return { data, width, height };
}

/** Distanza ellittica normalizzata dal centro dell'isola (1 = bordo dell'area vicina). */
export function fadeDistance(lat: number, lng: number): number {
  const { latMin, latMax, lngMin, lngMax } = SKY_BOUNDS;
  const semiLat = Math.min(latMax - SKY_FADE_CENTER.lat, SKY_FADE_CENTER.lat - latMin);
  const semiLng = Math.min(lngMax - SKY_FADE_CENTER.lng, SKY_FADE_CENTER.lng - lngMin);
  return Math.hypot((lng - SKY_FADE_CENTER.lng) / semiLng, (lat - SKY_FADE_CENTER.lat) / semiLat);
}

/** Sfumatura dell'area vicina: piena sull'isola, a zero sul bordo di SKY_BOUNDS (ellisse). */
export const skyFade = (lat: number, lng: number): number => edgeFade(fadeDistance(lat, lng));

/** Da qui (0–1, dal centro verso il bordo) comincia la sfumatura delle aree larghe. */
const AREA_FADE_INNER = 0.88;

/**
 * Sfumatura sul bordo di un'area rettangolare: piena all'interno, a zero sul
 * bordo, con gli angoli arrotondati (norma 4: un rettangolo "morbido", così
 * non si vedono spigoli). Fuori dall'area è sempre 0: lì la griglia non ha dati.
 */
export function areaFade(area: Area): (lat: number, lng: number) => number {
  const cLat = (area.latMin + area.latMax) / 2;
  const cLng = (area.lngMin + area.lngMax) / 2;
  const hLat = (area.latMax - area.latMin) / 2;
  const hLng = (area.lngMax - area.lngMin) / 2;
  return (lat, lng) => {
    const x = Math.abs(lng - cLng) / hLng;
    const y = Math.abs(lat - cLat) / hLat;
    if (x >= 1 || y >= 1) return 0;
    const d = Math.sqrt(Math.sqrt(x ** 4 + y ** 4));
    if (d <= AREA_FADE_INNER) return 1;
    if (d >= 1) return 0;
    const k = 1 - (d - AREA_FADE_INNER) / (1 - AREA_FADE_INNER);
    return k * k * (3 - 2 * k);
  };
}

/** Nuvole: solo sull'area vicina (attorno alla Sardegna), come sempre. */
export function renderCloudPixels(grid: WeatherGrid, t: number, width: number) {
  return renderGridPixels(SKY_BOUNDS, width, (lat, lng) => cloudPixel(sampleGrid(grid, grid.cloudPct[t], lat, lng)), skyFade);
}

/** Pioggia: solo sull'area vicina (attorno alla Sardegna), come sempre. */
export function renderRainPixels(grid: WeatherGrid, t: number, width: number) {
  return renderGridPixels(SKY_BOUNDS, width, (lat, lng) => rainPixel(sampleGrid(grid, grid.precipMm[t], lat, lng)), skyFade);
}

/**
 * Vento: intensità, NON rischio (palette Maestrale, design S1 06/11). Scala
 * CONTINUA (scelta dell'autore, 06/11: il vento cambia molto da un punto
 * all'altro e le 4 fasce di prima lo nascondevano): il colore si sfuma nodo
 * per nodo tra i gradini qui sotto, famiglia lilla, mai verde/giallo/rosso
 * (quelli sono il semaforo). Oltre 30 kt resta il viola più scuro.
 */
export const WIND_STOPS: [kt: number, rgb: Rgb][] = [
  [0, [238, 236, 250]], // #eeecfa
  [5, [211, 202, 244]], // #d3caf4
  [10, [179, 162, 237]], // #b3a2ed
  [15, [146, 120, 228]], // #9278e4
  [20, [117, 82, 216]], // #7552d8
  [25, [91, 52, 201]], // #5b34c9
  [30, [69, 32, 158]], // #45209e
];

export const windRgb = (kt: number): Rgb => interpolateStops(WIND_STOPS, Math.max(kt, 0));

/** Dentro la scala l'opacità sale con la velocità: calma quasi trasparente,
 *  vento forte pieno. */
export function windPixel(kt: number): Rgba {
  if (Number.isNaN(kt)) return [0, 0, 0, 0]; // dato mancante: niente colore
  const [r, g, b] = windRgb(kt);
  const a = 0.18 + Math.min(Math.max(kt, 0) / 30, 1) * 0.4;
  return [r, g, b, Math.round(a * 255)];
}

/** Vento su tutta l'area che la griglia copre davvero (v. gridArea). */
export function renderWindPixels(grid: WeatherGrid, t: number) {
  const area = gridArea(grid);
  return {
    area,
    ...renderGridPixels(
      area,
      fieldImageWidth(area),
      (lat, lng) => windPixel(sampleGrid(grid, grid.windKt[t], lat, lng)),
      areaFade(area),
    ),
  };
}

/**
 * Frecce di direzione del vento come punti GeoJSON (la mappa le disegna
 * nitide a qualunque zoom). `step` in gradi: più fitto da vicino. Direzione
 * interpolata sulle componenti u/v (mai sull'angolo: tra 350° e 10° la
 * media degli angoli darebbe 180°, cioè il verso opposto). `rot` è la
 * rotta verso cui SOFFIA (provenienza + 180°), per una freccia disegnata
 * rivolta a nord. Niente frecce dove il livello è già sfumato via o il
 * dato manca. `offset` (in passi, 0.5 = centro della maglia) sposta il
 * reticolo: i numeri usano 1, così cadono tra una freccia e l'altra.
 */
export function windArrowFeatures(grid: WeatherGrid, t: number, step: number, offset = 0.5) {
  const area = gridArea(grid);
  const fade = areaFade(area);
  const { latMin, latMax, lngMin, lngMax } = area;
  const u = new Float32Array(grid.windKt[t].length);
  const v = new Float32Array(grid.windKt[t].length);
  grid.windKt[t].forEach((kt, i) => {
    const r = toRad(grid.windDirDeg[t][i]);
    u[i] = kt * Math.sin(r);
    v[i] = kt * Math.cos(r);
  });
  const features: GeoJSON.Feature<GeoJSON.Point, { rot: number; kt: number }>[] = [];
  for (let lat = latMin + step * offset; lat < latMax; lat += step) {
    for (let lng = lngMin + step * offset; lng < lngMax; lng += step) {
      if (fade(lat, lng) < 0.35) continue;
      const uu = sampleGrid(grid, u, lat, lng);
      const vv = sampleGrid(grid, v, lat, lng);
      const kt = Math.hypot(uu, vv);
      if (Number.isNaN(kt)) continue;
      const from = (Math.atan2(uu, vv) * 180) / Math.PI;
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [lng, lat] },
        properties: { rot: (from + 180 + 360) % 360, kt },
      });
    }
  }
  return { type: "FeatureCollection" as const, features };
}

/**
 * Sfumatura ellittica (niente bordi dritti che tradiscano il rettangolo):
 * piena fino a SKY_FADE_INNER, poi scende con una curva morbida
 * (smoothstep) fino a trasparente sul bordo dell'area.
 */
export function edgeFade(d: number): number {
  if (d <= SKY_FADE_INNER) return 1;
  if (d >= 1) return 0;
  const x = (1 - (d - SKY_FADE_INNER) / (1 - SKY_FADE_INNER));
  return x * x * (3 - 2 * x);
}

type ImageCoordinates = [[number, number], [number, number], [number, number], [number, number]];

/** Angoli di un'area per l'image source MapLibre: NO, NE, SE, SO come [lng, lat]. */
export const imageCoordinates = (area: Area): ImageCoordinates => [
  [area.lngMin, area.latMax],
  [area.lngMax, area.latMax],
  [area.lngMax, area.latMin],
  [area.lngMin, area.latMin],
];
export const SKY_IMAGE_COORDINATES = imageCoordinates(SKY_BOUNDS);

/**
 * Testo dei nodi sulla mappa: sempre interi. Si arrotonda PRIMA: MapLibre ignora
 * `"max-fraction-digits": 0` (per lui lo zero vale "non indicato") e scriveva "20,333 kt".
 */
export const windLabel = (locale: string): ExpressionSpecification => ["number-format", ["round", ["get", "kt"]], { locale }];
