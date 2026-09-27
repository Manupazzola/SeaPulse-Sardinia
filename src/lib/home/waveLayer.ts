/**
 * Livello onde "a macchie": stessa griglia e stessa resa dei livelli vento
 * e nuvole (vedi weatherGrid.ts), ma dati dalla Marine API di Open-Meteo e
 * con una MASCHERA della costa vera: il colore si ferma esattamente sulla
 * riva invece di sbavare sulla terra.
 */
import {
  edgeFade,
  fadeDistance,
  GRID_FORECAST_DAYS,
  hoursFrom,
  packSeries,
  renderGridPixels,
  sampleGrid,
  SKY_BOUNDS,
  SKY_LATS,
  SKY_LNGS,
  unpackSeries,
} from "./weatherGrid";

export type WaveGrid = {
  lats: number[];
  lngs: number[];
  /** Ore UTC come "YYYY-MM-DDTHH". */
  times: string[];
  /** Altezza significativa (m) e direzione di PROVENIENZA, riga per riga. */
  heightM: Float32Array[];
  dirDeg: Float32Array[];
};

/** Griglia onde come arriva da /api/grid/waves: buchi già riempiti dal server, formato di packSeries. */
export type WaveGridWire = { lats: number[]; lngs: number[]; t0: string; hours: number; heightM: number[]; dirDeg: number[] };

/** Precisione spedita: altezza al centimetro, direzione a 5°. */
const WAVE_SCALE = { heightM: 100, dirDeg: 1 / 5 } as const;

export function waveGridToWire(g: WaveGrid): WaveGridWire {
  return {
    lats: g.lats,
    lngs: g.lngs,
    t0: g.times[0],
    hours: g.times.length,
    heightM: packSeries(g.heightM, WAVE_SCALE.heightM),
    dirDeg: packSeries(g.dirDeg, WAVE_SCALE.dirDeg),
  };
}

export function waveGridFromWire(w: WaveGridWire): WaveGrid {
  const n = w.lats.length * w.lngs.length;
  return {
    lats: w.lats,
    lngs: w.lngs,
    times: hoursFrom(w.t0, w.hours),
    heightM: unpackSeries(w.heightM, WAVE_SCALE.heightM, w.hours, n),
    dirDeg: unpackSeries(w.dirDeg, WAVE_SCALE.dirDeg, w.hours, n),
  };
}

/** Anelli [lng, lat] della costa (terra = dentro), da public/coastline.json. */
export type Coastline = { rings: [number, number][][] };

export function waveGridUrl(): string {
  const lat: number[] = [];
  const lng: number[] = [];
  for (const la of SKY_LATS) for (const ln of SKY_LNGS) {
    lat.push(la);
    lng.push(ln);
  }
  const url = new URL("https://marine-api.open-meteo.com/v1/marine");
  url.searchParams.set("latitude", lat.join(","));
  url.searchParams.set("longitude", lng.join(","));
  url.searchParams.set("hourly", "wave_height,wave_direction");
  url.searchParams.set("forecast_days", GRID_FORECAST_DAYS);
  url.searchParams.set("timezone", "GMT");
  return url.toString();
}

type MarinePoint = { hourly: { time: string[]; wave_height: (number | null)[]; wave_direction: (number | null)[] } };

/**
 * Riempie i punti senza dato (terra, ma anche mare sotto costa dove il
 * modello marino, a maglia larga, non arriva) con la media dei vicini che
 * un dato ce l'hanno, allargandosi finché non resta nulla di vuoto. La
 * direzione si media sulle componenti u/v, mai sull'angolo. Senza questo
 * il colore si fermerebbe qualche km prima della riva, lasciando un buco
 * proprio dove interessa di più; tanto sulla terra poi c'è la maschera.
 */
export function fillGaps(height: Float32Array, dir: Float32Array, rows: number, cols: number): void {
  const u = new Float32Array(height.length);
  const v = new Float32Array(height.length);
  for (let i = 0; i < height.length; i++) {
    if (Number.isNaN(height[i])) continue;
    const r = (dir[i] * Math.PI) / 180;
    u[i] = Math.sin(r);
    v[i] = Math.cos(r);
  }
  for (let pass = 0; pass < rows + cols; pass++) {
    const missing: number[] = [];
    for (let i = 0; i < height.length; i++) if (Number.isNaN(height[i])) missing.push(i);
    if (missing.length === 0) return;
    if (missing.length === height.length) return; // nessun dato da cui partire
    const updates: [number, number, number, number][] = [];
    for (const i of missing) {
      const y = Math.floor(i / cols);
      const x = i % cols;
      let h = 0;
      let uu = 0;
      let vv = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const yy = y + dy;
        const xx = x + dx;
        if (yy < 0 || xx < 0 || yy >= rows || xx >= cols) continue;
        const j = yy * cols + xx;
        if (Number.isNaN(height[j])) continue;
        h += height[j];
        uu += u[j];
        vv += v[j];
        n++;
      }
      if (n) updates.push([i, h / n, uu / n, vv / n]);
    }
    for (const [i, h, uu, vv] of updates) {
      height[i] = h;
      u[i] = uu;
      v[i] = vv;
      dir[i] = ((Math.atan2(uu, vv) * 180) / Math.PI + 360) % 360;
    }
  }
}

export function parseWaveGrid(body: MarinePoint[]): WaveGrid {
  const rows = SKY_LATS.length;
  const cols = SKY_LNGS.length;
  const n = rows * cols;
  if (!Array.isArray(body) || body.length !== n) {
    throw new Error(`Griglia onde incompleta: attesi ${n} punti, arrivati ${Array.isArray(body) ? body.length : 0}`);
  }
  const times = body[0].hourly.time.map((t) => t.slice(0, 13));
  const heightM = times.map(() => new Float32Array(n).fill(NaN));
  const dirDeg = times.map(() => new Float32Array(n).fill(NaN));
  body.forEach((p, i) => {
    for (let t = 0; t < times.length; t++) {
      const h = p.hourly.wave_height[t];
      const d = p.hourly.wave_direction[t];
      if (h != null && d != null) {
        heightM[t][i] = h;
        dirDeg[t][i] = d;
      }
    }
  });
  for (let t = 0; t < times.length; t++) fillGaps(heightM[t], dirDeg[t], rows, cols);
  return { lats: SKY_LATS, lngs: SKY_LNGS, times, heightM, dirDeg };
}

/**
 * Stessa scala a 5 fasce già decisa per le onde (waveIntensity.ts: verde <
 * 0.7 m, blu < 1.5, viola chiaro < 2.5, viola scuro < 3.5, rosso oltre),
 * stessi hex della mappa. Più onda = più pieno.
 */
export const WAVE_BANDS: [maxM: number, rgb: [number, number, number]][] = [
  // due verdi (scelti con l'utente): chiaro = quasi piatto, scuro = onda piccola
  [0.2, [134, 239, 172]],
  [0.7, [22, 163, 74]],
  [1.5, [59, 130, 246]],
  [2.5, [167, 139, 250]],
  [3.5, [124, 58, 237]],
  [Infinity, [244, 88, 106]],
];

export function wavePixel(heightM: number): [number, number, number, number] {
  const [, rgb] = WAVE_BANDS.find(([max]) => heightM < max)!;
  const a = 0.22 + Math.min(Math.max(heightM, 0) / 3, 1) * 0.38;
  return [rgb[0], rgb[1], rgb[2], Math.round(a * 255)];
}

export function renderWavePixels(grid: WaveGrid, t: number, width: number) {
  return renderGridPixels(width, (lat, lng) => wavePixel(sampleGrid(grid, grid.heightM[t], lat, lng)));
}

/** Ampiezza (gradi di latitudine) delle fasce dell'indice dei tratti di costa. */
const LAND_BAND_DEG = 0.01;

/**
 * Crea un test "è terra?" veloce. Ray casting classico, ma i tratti di
 * costa sono indicizzati per fasce di latitudine: un raggio orizzontale può
 * incrociare solo i tratti che attraversano la sua latitudine, quindi ogni
 * verifica guarda poche decine di tratti invece di tutti i ~10.000 punti
 * della costa (serve per le migliaia di posizioni dei simboli).
 */
export function landTester(coast: Coastline): (lng: number, lat: number) => boolean {
  const lat0 = SKY_BOUNDS.latMin - 1;
  const bands = new Map<number, [number, number, number, number][]>();
  for (const ring of coast.rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi === yj) continue;
      const b0 = Math.floor((Math.min(yi, yj) - lat0) / LAND_BAND_DEG);
      const b1 = Math.floor((Math.max(yi, yj) - lat0) / LAND_BAND_DEG);
      for (let b = b0; b <= b1; b++) {
        let list = bands.get(b);
        if (!list) bands.set(b, (list = []));
        list.push([xi, yi, xj, yj]);
      }
    }
  }
  return (lng, lat) => {
    const edges = bands.get(Math.floor((lat - lat0) / LAND_BAND_DEG));
    if (!edges) return false;
    let inside = false;
    for (const [xi, yi, xj, yj] of edges) {
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
}

/**
 * Test esatto "il simbolo tocca la costa?": un tratto di costa passa
 * dentro l'ellisse (semiassi rLng, rLat in gradi) attorno al punto. Stesso
 * indice per fasce di latitudine del test terra. Serve oltre al campionare
 * alcuni punti del bordo: gli isolotti sottili passavano in mezzo ai
 * campioni (misurato: 1-2 simboli per livello).
 */
export function coastTouchTester(
  coast: Coastline,
): (lng: number, lat: number, rLng: number, rLat: number) => boolean {
  const lat0 = SKY_BOUNDS.latMin - 1;
  const bands = new Map<number, [number, number, number, number][]>();
  for (const ring of coast.rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      const b0 = Math.floor((Math.min(yi, yj) - lat0) / LAND_BAND_DEG);
      const b1 = Math.floor((Math.max(yi, yj) - lat0) / LAND_BAND_DEG);
      for (let b = b0; b <= b1; b++) {
        let list = bands.get(b);
        if (!list) bands.set(b, (list = []));
        list.push([xi, yi, xj, yj]);
      }
    }
  }
  return (lng, lat, rLng, rLat) => {
    const b0 = Math.floor((lat - rLat - lat0) / LAND_BAND_DEG);
    const b1 = Math.floor((lat + rLat - lat0) / LAND_BAND_DEG);
    for (let b = b0; b <= b1; b++) {
      for (const [xi, yi, xj, yj] of bands.get(b) ?? []) {
        // coordinate normalizzate: l'ellisse diventa il cerchio unitario
        const ax = (xi - lng) / rLng;
        const ay = (yi - lat) / rLat;
        const bx = (xj - lng) / rLng;
        const by = (yj - lat) / rLat;
        const dx = bx - ax;
        const dy = by - ay;
        const len2 = dx * dx + dy * dy;
        const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
        if (Math.hypot(ax + t * dx, ay + t * dy) < 1) return true;
      }
    }
    return false;
  };
}

/** Un livello di densità dei simboli di direzione onda. */
export type ArrowLevel = {
  stepDeg: number;
  minzoom: number;
  maxzoom: number;
  /** Solo entro questa distanza (km) da uno spot: i livelli più fitti
   *  servono a chi guarda uno spot, non su tutto il mare. */
  nearSpotKm?: number;
};

/**
 * Densità scelta misurando lo spazio a video: a ogni livello i simboli
 * restano distanti ~60-80 px tra loro (mai sovrapposti) e ogni volta che lo
 * zoom li allontana troppo subentra il livello successivo più fitto. Prima
 * erano 2 livelli: a zoom 13 i simboli distavano >1000 px e vicino agli
 * spot non se ne vedeva nessuno (misurato).
 */
export const WAVE_ARROW_LEVELS: ArrowLevel[] = [
  { stepDeg: 0.3, minzoom: 7.5, maxzoom: 9 },
  { stepDeg: 0.1, minzoom: 9, maxzoom: 10.5 },
  { stepDeg: 0.035, minzoom: 10.5, maxzoom: 12 },
  { stepDeg: 0.012, minzoom: 12, maxzoom: 24, nearSpotKm: 8 },
];

/** Raggio del simbolo a video: 24 px × dimensione massima 1.2, più margine. */
const ARROW_RADIUS_PX = 16;

/** Pixel per grado di longitudine a un dato zoom (mondo MapLibre = 512 px). */
const pxPerDeg = (zoom: number) => (512 * 2 ** zoom) / 360;

/** Qualcosa da non coprire: centro e mezza larghezza/altezza in pixel. */
export type ArrowObstacle = { lng: number; lat: number; halfWpx: number; halfHpx: number };

/**
 * Posizioni valide dei simboli per un livello. Scartato ogni punto il cui
 * simbolo, alla dimensione in cui viene disegnato al primo zoom del livello
 * (il più piccolo, quindi il caso peggiore), tocca la terra o copre uno
 * spot / un badge. Dipende solo dalla costa e dai marker, non dall'ora:
 * si calcola una volta e si riusa per tutte le ore.
 */
export function arrowSites(
  level: ArrowLevel,
  isLand: (lng: number, lat: number) => boolean,
  touchesCoast: (lng: number, lat: number, rLng: number, rLat: number) => boolean,
  spots: { lng: number; lat: number }[],
  obstacles: ArrowObstacle[],
): [number, number][] {
  const { latMin, latMax, lngMin, lngMax } = SKY_BOUNDS;
  const p = pxPerDeg(level.minzoom);
  const kmPerDegLat = 110.57;
  const nearSpot = (lng: number, lat: number) =>
    spots.some(
      (s) =>
        Math.hypot((lng - s.lng) * kmPerDegLat * Math.cos((s.lat * Math.PI) / 180), (lat - s.lat) * kmPerDegLat) <=
        level.nearSpotKm!,
    );
  const sites: [number, number][] = [];
  for (let iy = 0; latMin + (iy + 0.5) * level.stepDeg < latMax; iy++) {
    const lat = latMin + (iy + 0.5) * level.stepDeg;
    const cos = Math.cos((lat * Math.PI) / 180);
    const rLng = ARROW_RADIUS_PX / p;
    const rLat = (ARROW_RADIUS_PX * cos) / p;
    for (let ix = 0; lngMin + (ix + 0.5) * level.stepDeg < lngMax; ix++) {
      const lng = lngMin + (ix + 0.5) * level.stepDeg;
      if (edgeFade(fadeDistance(lat, lng)) < 0.35) continue;
      if (level.nearSpotKm !== undefined && !nearSpot(lng, lat)) continue;
      if (isLand(lng, lat)) continue;
      if (touchesCoast(lng, lat, rLng, rLat)) continue;
      const covers = obstacles.some(
        (o) =>
          Math.abs((lng - o.lng) * p) < o.halfWpx + ARROW_RADIUS_PX &&
          Math.abs(((lat - o.lat) * p) / cos) < o.halfHpx + ARROW_RADIUS_PX,
      );
      if (!covers) sites.push([lng, lat]);
    }
  }
  return sites;
}

/**
 * Simbolini di direzione dell'onda sulle posizioni già validate, solo dove
 * c'è onda vera: sotto 0.2 m è mare piatto e, come per le icone, non si
 * mostra una direzione che non c'è. `rot` = verso cui va l'onda.
 */
export function waveArrowFeatures(grid: WaveGrid, t: number, sites: [number, number][]) {
  const n = grid.heightM[t].length;
  const u = new Float32Array(n);
  const v = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = (grid.dirDeg[t][i] * Math.PI) / 180;
    u[i] = Math.sin(r);
    v[i] = Math.cos(r);
  }
  const features: GeoJSON.Feature<GeoJSON.Point, { rot: number; h: number }>[] = [];
  for (const [lng, lat] of sites) {
    const h = sampleGrid(grid, grid.heightM[t], lat, lng);
    if (h < 0.2) continue;
    const from = (Math.atan2(sampleGrid(grid, u, lat, lng), sampleGrid(grid, v, lat, lng)) * 180) / Math.PI;
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [lng, lat] },
      properties: { rot: (from + 180 + 360) % 360, h },
    });
  }
  return { type: "FeatureCollection" as const, features };
}
