/**
 * Livelli "a macchie" stile Windy (nuvole/pioggia e vento): una griglia
 * regolare di punti su tutta la Sardegna (non i pochi punti zona),
 * interpolata in un'immagine sopra la mappa. La griglia la scarica il
 * server (src/app/api/grid/weather, con cache: vedi src/lib/grid/gridCache.ts),
 * mai il browser. Una sola richiesta per tutte le variabili, così vento e
 * nuvole non raddoppiano le chiamate.
 */

/** Area ben più larga dell'isola: la sfumatura verso il trasparente deve
 *  avvenire in mare aperto, non sopra la costa (con i vecchi limiti a sud
 *  restava ~1 km sotto Capo Teulada e da lontano si vedeva un rettangolo
 *  grigio, segnalato dall'utente). Passo 0.3° per restare sui ~170 punti. */
export const SKY_BOUNDS = { latMin: 38.1, latMax: 42.0, lngMin: 7.2, lngMax: 10.5 } as const;
export const SKY_STEP_DEG = 0.3;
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
  /** Vento a 10 m in nodi e direzione di PROVENIENZA (convenzione meteo). */
  windKt: Float32Array[];
  windDirDeg: Float32Array[];
};

function range(min: number, max: number, step: number): number[] {
  const out: number[] = [];
  for (let v = min; v <= max + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

export const SKY_LATS = range(SKY_BOUNDS.latMin, SKY_BOUNDS.latMax, SKY_STEP_DEG);
export const SKY_LNGS = range(SKY_BOUNDS.lngMin, SKY_BOUNDS.lngMax, SKY_STEP_DEG);

/**
 * Giorni di previsione chiesti (da mezzanotte UTC di oggi): 8, il massimo
 * della Marine API, per coprire "adesso + 7 giorni" a qualunque ora — la
 * cache si rinnova anche a ogni cambio di giorno (src/lib/grid/gridRoute.ts).
 * Per Open-Meteo non costa di più (conta doppio solo oltre le 2 settimane).
 */
export const GRID_FORECAST_DAYS = "8";

/** Open-Meteo accetta liste di coordinate APPAIATE (non un prodotto cartesiano). */
export function weatherGridUrl(): string {
  const lat: number[] = [];
  const lng: number[] = [];
  for (const la of SKY_LATS) for (const ln of SKY_LNGS) {
    lat.push(la);
    lng.push(ln);
  }
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", lat.join(","));
  url.searchParams.set("longitude", lng.join(","));
  url.searchParams.set("hourly", "cloud_cover,precipitation,wind_speed_10m,wind_direction_10m");
  url.searchParams.set("wind_speed_unit", "kn");
  url.searchParams.set("forecast_days", GRID_FORECAST_DAYS);
  url.searchParams.set("timezone", "GMT");
  return url.toString();
}

type OpenMeteoPoint = {
  hourly: {
    time: string[];
    cloud_cover: (number | null)[];
    precipitation: (number | null)[];
    wind_speed_10m: (number | null)[];
    wind_direction_10m: (number | null)[];
  };
};

export function parseWeatherGrid(body: OpenMeteoPoint[]): WeatherGrid {
  const n = SKY_LATS.length * SKY_LNGS.length;
  if (!Array.isArray(body) || body.length !== n) {
    throw new Error(`Griglia meteo incompleta: attesi ${n} punti, arrivati ${Array.isArray(body) ? body.length : 0}`);
  }
  const times = body[0].hourly.time.map((t) => t.slice(0, 13));
  const cloudPct = times.map(() => new Float32Array(n));
  const precipMm = times.map(() => new Float32Array(n));
  const windKt = times.map(() => new Float32Array(n));
  const windDirDeg = times.map(() => new Float32Array(n));
  body.forEach((p, i) => {
    for (let t = 0; t < times.length; t++) {
      cloudPct[t][i] = p.hourly.cloud_cover[t] ?? 0;
      precipMm[t][i] = p.hourly.precipitation[t] ?? 0;
      windKt[t][i] = p.hourly.wind_speed_10m[t] ?? 0;
      windDirDeg[t][i] = p.hourly.wind_direction_10m[t] ?? 0;
    }
  });
  return { lats: SKY_LATS, lngs: SKY_LNGS, times, cloudPct, precipMm, windKt, windDirDeg };
}

/**
 * Formato compatto delle griglie da /api/grid/* (−56% dopo gzip rispetto a
 * array per ora, misurato sui dati veri): per ogni variabile i valori sono
 * interi (valore × `scale`), ordinati PUNTO per punto (la serie di ogni punto
 * è contigua) e salvati come differenza dall'ora prima. Le serie meteo
 * cambiano poco da un'ora all'altra: restano tanti numeri piccoli e ripetuti,
 * che la compressione HTTP riduce moltissimo.
 */
export function packSeries(values: Float32Array[], scale: number): number[] {
  const hours = values.length;
  const points = hours ? values[0].length : 0;
  const out = new Array<number>(hours * points);
  let k = 0;
  for (let i = 0; i < points; i++) {
    let prev = 0;
    for (let t = 0; t < hours; t++) {
      const q = Math.round(values[t][i] * scale);
      out[k++] = t === 0 ? q : q - prev;
      prev = q;
    }
  }
  return out;
}

export function unpackSeries(data: number[], scale: number, hours: number, points: number): Float32Array[] {
  const values = Array.from({ length: hours }, () => new Float32Array(points));
  let k = 0;
  for (let i = 0; i < points; i++) {
    let q = 0;
    for (let t = 0; t < hours; t++) {
      q = t === 0 ? data[k++] : q + data[k++];
      values[t][i] = q / scale;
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

export function weatherGridToWire(g: WeatherGrid): WeatherGridWire {
  return {
    lats: g.lats,
    lngs: g.lngs,
    t0: g.times[0],
    hours: g.times.length,
    cloudPct: packSeries(g.cloudPct, WEATHER_SCALE.cloudPct),
    precipMm: packSeries(g.precipMm, WEATHER_SCALE.precipMm),
    windKt: packSeries(g.windKt, WEATHER_SCALE.windKt),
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
    windKt: unpack(w.windKt, WEATHER_SCALE.windKt),
    windDirDeg: unpack(w.windDirDeg, WEATHER_SCALE.windDirDeg),
  };
}

/** Interpolazione bilineare di un valore della griglia in (lat, lng). */
export function sampleGrid(grid: Pick<WeatherGrid, "lats" | "lngs">, values: Float32Array, lat: number, lng: number): number {
  const { lats, lngs } = grid;
  const fy = Math.min(Math.max((lat - lats[0]) / SKY_STEP_DEG, 0), lats.length - 1);
  const fx = Math.min(Math.max((lng - lngs[0]) / SKY_STEP_DEG, 0), lngs.length - 1);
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

function rainRgb(mm: number): [number, number, number] {
  if (mm <= RAIN_STOPS[0][0]) return RAIN_STOPS[0][1];
  for (let i = 1; i < RAIN_STOPS.length; i++) {
    const [m1, c1] = RAIN_STOPS[i];
    const [m0, c0] = RAIN_STOPS[i - 1];
    if (mm <= m1) {
      const t = (mm - m0) / (m1 - m0);
      return [0, 1, 2].map((k) => Math.round(c0[k] + (c1[k] - c0[k]) * t)) as [number, number, number];
    }
  }
  return RAIN_STOPS[RAIN_STOPS.length - 1][1];
}

/**
 * Colore di un punto: nuvole come velo bianco (più coperto = più opaco),
 * pioggia colorata SOPRA il velo. Restituisce RGBA 0-255.
 */
export function skyPixel(cloudPct: number, precipMm: number): [number, number, number, number] {
  const cloudA = Math.min(Math.max(cloudPct, 0), 100) / 100 * 0.62;
  if (precipMm < RAIN_MIN_MM) return [236, 241, 246, Math.round(cloudA * 255)];
  const [r, g, b] = rainRgb(precipMm);
  // pioggia leggera un po' più trasparente, forte quasi piena
  const rainA = Math.min(0.55 + precipMm / 20, 0.85);
  const a = rainA + cloudA * (1 - rainA);
  const mix = (rc: number, cc: number) => Math.round((rc * rainA + cc * cloudA * (1 - rainA)) / a);
  return [mix(r, 236), mix(g, 241), mix(b, 246), Math.round(a * 255)];
}

const toRad = (d: number) => (d * Math.PI) / 180;
const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + toRad(lat) / 2));
const latFromMercY = (y: number) => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * (180 / Math.PI);

/**
 * Da [lng, lat] al pixel dell'immagine del livello (larga `width`, alta
 * `height`): stessa proiezione di renderGridPixels (colonne lineari in
 * longitudine, righe lineari in Mercatore). Serve a disegnare la maschera
 * della costa esattamente allineata alle macchie.
 */
export function imagePixel(lng: number, lat: number, width: number, height: number): [number, number] {
  const { latMin, latMax, lngMin, lngMax } = SKY_BOUNDS;
  const yTop = mercY(latMax);
  return [
    ((lng - lngMin) / (lngMax - lngMin)) * width,
    ((yTop - mercY(lat)) / (yTop - mercY(latMin))) * height,
  ];
}

type Rgba = [number, number, number, number];

/**
 * Immagine RGBA di un livello: `pixel(lat, lng)` dà il colore di ogni
 * punto. Le RIGHE sono equispaziate in Mercatore (non in latitudine),
 * perché l'image source di MapLibre stira l'immagine linearmente tra i 4
 * angoli in coordinate Mercatore: così la macchia cade esattamente sopra il
 * punto giusto. Bordo sfumato a ellisse per non vedere il rettangolo.
 */
export function renderGridPixels(
  width: number,
  pixel: (lat: number, lng: number) => Rgba,
): { data: Uint8ClampedArray<ArrayBuffer>; height: number } {
  const { latMin, latMax, lngMin, lngMax } = SKY_BOUNDS;
  const yTop = mercY(latMax);
  const yBot = mercY(latMin);
  const height = Math.round((width * (yTop - yBot)) / toRad(lngMax - lngMin));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row++) {
    const lat = latFromMercY(yTop - ((row + 0.5) / height) * (yTop - yBot));
    for (let col = 0; col < width; col++) {
      const lng = lngMin + ((col + 0.5) / width) * (lngMax - lngMin);
      const px = pixel(lat, lng);
      const i = (row * width + col) * 4;
      data[i] = px[0];
      data[i + 1] = px[1];
      data[i + 2] = px[2];
      data[i + 3] = Math.round(px[3] * edgeFade(fadeDistance(lat, lng)));
    }
  }
  return { data, height };
}

/** Distanza ellittica normalizzata dal centro dell'isola (1 = bordo area). */
export function fadeDistance(lat: number, lng: number): number {
  const { latMin, latMax, lngMin, lngMax } = SKY_BOUNDS;
  const semiLat = Math.min(latMax - SKY_FADE_CENTER.lat, SKY_FADE_CENTER.lat - latMin);
  const semiLng = Math.min(lngMax - SKY_FADE_CENTER.lng, SKY_FADE_CENTER.lng - lngMin);
  return Math.hypot((lng - SKY_FADE_CENTER.lng) / semiLng, (lat - SKY_FADE_CENTER.lat) / semiLat);
}

export function renderSkyPixels(grid: WeatherGrid, t: number, width: number) {
  return renderGridPixels(width, (lat, lng) =>
    skyPixel(sampleGrid(grid, grid.cloudPct[t], lat, lng), sampleGrid(grid, grid.precipMm[t], lat, lng)),
  );
}

/**
 * Vento: STESSA scala del semaforo già confermata per la mappa (verde < 12
 * kt, giallo 12-20, rosso ≥ 20, vedi windIntensity.ts) — stessi hex di
 * RISK_COLOR, nessuna scala nuova inventata. Dentro ogni fascia l'opacità
 * sale con la velocità: calma quasi trasparente, vento forte pieno.
 */
export const WIND_BANDS: [maxKt: number, rgb: [number, number, number]][] = [
  // due verdi come per le onde: chiaro = quasi calma, scuro = brezza
  [6, [134, 239, 172]],
  [12, [22, 163, 74]],
  [20, [251, 191, 36]],
  [Infinity, [244, 88, 106]],
];

export function windPixel(kt: number): Rgba {
  const [, rgb] = WIND_BANDS.find(([max]) => kt < max)!;
  const a = 0.18 + Math.min(Math.max(kt, 0) / 30, 1) * 0.4;
  return [rgb[0], rgb[1], rgb[2], Math.round(a * 255)];
}

export function renderWindPixels(grid: WeatherGrid, t: number, width: number) {
  return renderGridPixels(width, (lat, lng) => windPixel(sampleGrid(grid, grid.windKt[t], lat, lng)));
}

/**
 * Frecce di direzione del vento come punti GeoJSON (la mappa le disegna
 * nitide a qualunque zoom). `step` in gradi: più fitto da vicino. Direzione
 * interpolata sulle componenti u/v (mai sull'angolo: tra 350° e 10° la
 * media degli angoli darebbe 180°, cioè il verso opposto). `rot` è la
 * rotta verso cui SOFFIA (provenienza + 180°), per una freccia disegnata
 * rivolta a nord. Niente frecce dove il livello è già sfumato via.
 */
export function windArrowFeatures(grid: WeatherGrid, t: number, step: number) {
  const { latMin, latMax, lngMin, lngMax } = SKY_BOUNDS;
  const u = new Float32Array(grid.windKt[t].length);
  const v = new Float32Array(grid.windKt[t].length);
  grid.windKt[t].forEach((kt, i) => {
    const r = toRad(grid.windDirDeg[t][i]);
    u[i] = kt * Math.sin(r);
    v[i] = kt * Math.cos(r);
  });
  const features: GeoJSON.Feature<GeoJSON.Point, { rot: number; kt: number }>[] = [];
  for (let lat = latMin + step / 2; lat < latMax; lat += step) {
    for (let lng = lngMin + step / 2; lng < lngMax; lng += step) {
      if (edgeFade(fadeDistance(lat, lng)) < 0.35) continue;
      const uu = sampleGrid(grid, u, lat, lng);
      const vv = sampleGrid(grid, v, lat, lng);
      const kt = Math.hypot(uu, vv);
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

/** Angoli per l'image source MapLibre: NO, NE, SE, SO come [lng, lat]. */
export const SKY_IMAGE_COORDINATES: [[number, number], [number, number], [number, number], [number, number]] = [
  [SKY_BOUNDS.lngMin, SKY_BOUNDS.latMax],
  [SKY_BOUNDS.lngMax, SKY_BOUNDS.latMax],
  [SKY_BOUNDS.lngMax, SKY_BOUNDS.latMin],
  [SKY_BOUNDS.lngMin, SKY_BOUNDS.latMin],
];
