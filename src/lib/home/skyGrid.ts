/**
 * Livello "a macchie" nuvole + pioggia stile Windy: una griglia regolare di
 * punti su tutta la Sardegna (non i pochi punti zona), interpolata in
 * un'immagine sopra la mappa. PROVA reversibile: la griglia si scarica dal
 * browser direttamente da Open-Meteo (niente tabella/cron nuovi) — se il
 * livello resta, va spostato nel cron con cache come il resto dei dati.
 */

export const SKY_BOUNDS = { latMin: 38.75, latMax: 41.5, lngMin: 7.75, lngMax: 10.0 } as const;
export const SKY_STEP_DEG = 0.25;

export type SkyGrid = {
  lats: number[]; // dal basso (sud) all'alto (nord)
  lngs: number[]; // da ovest a est
  /** Ore UTC come "YYYY-MM-DDTHH" (stesso taglio di hourOffsetToTimestamp().slice(0, 13)). */
  times: string[];
  /** Per ogni ora: valori riga per riga (lat), colonna per colonna (lng). */
  cloudPct: Float32Array[];
  precipMm: Float32Array[];
};

function range(min: number, max: number, step: number): number[] {
  const out: number[] = [];
  for (let v = min; v <= max + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

export const SKY_LATS = range(SKY_BOUNDS.latMin, SKY_BOUNDS.latMax, SKY_STEP_DEG);
export const SKY_LNGS = range(SKY_BOUNDS.lngMin, SKY_BOUNDS.lngMax, SKY_STEP_DEG);

/** Open-Meteo accetta liste di coordinate APPAIATE (non un prodotto cartesiano). */
export function skyGridUrl(): string {
  const lat: number[] = [];
  const lng: number[] = [];
  for (const la of SKY_LATS) for (const ln of SKY_LNGS) {
    lat.push(la);
    lng.push(ln);
  }
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", lat.join(","));
  url.searchParams.set("longitude", lng.join(","));
  url.searchParams.set("hourly", "cloud_cover,precipitation");
  url.searchParams.set("forecast_days", "4");
  url.searchParams.set("timezone", "GMT");
  return url.toString();
}

type OpenMeteoPoint = {
  hourly: { time: string[]; cloud_cover: (number | null)[]; precipitation: (number | null)[] };
};

export function parseSkyGrid(body: OpenMeteoPoint[]): SkyGrid {
  const n = SKY_LATS.length * SKY_LNGS.length;
  if (!Array.isArray(body) || body.length !== n) {
    throw new Error(`Griglia meteo incompleta: attesi ${n} punti, arrivati ${Array.isArray(body) ? body.length : 0}`);
  }
  const times = body[0].hourly.time.map((t) => t.slice(0, 13));
  const cloudPct = times.map(() => new Float32Array(n));
  const precipMm = times.map(() => new Float32Array(n));
  body.forEach((p, i) => {
    for (let t = 0; t < times.length; t++) {
      cloudPct[t][i] = p.hourly.cloud_cover[t] ?? 0;
      precipMm[t][i] = p.hourly.precipitation[t] ?? 0;
    }
  });
  return { lats: SKY_LATS, lngs: SKY_LNGS, times, cloudPct, precipMm };
}

/** Interpolazione bilineare di un valore della griglia in (lat, lng). */
export function sampleGrid(grid: SkyGrid, values: Float32Array, lat: number, lng: number): number {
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
 * Pixel RGBA dell'immagine per l'ora `t`. Le RIGHE sono equispaziate in
 * Mercatore (non in latitudine), perché l'image source di MapLibre stira
 * l'immagine linearmente tra i 4 angoli in coordinate Mercatore: così la
 * macchia cade esattamente sopra il punto giusto. Bordo sfumato per non
 * vedere il rettangolo della griglia a zoom basso.
 */
export function renderSkyPixels(grid: SkyGrid, t: number, width: number): { data: Uint8ClampedArray<ArrayBuffer>; height: number } {
  const { latMin, latMax, lngMin, lngMax } = SKY_BOUNDS;
  const yTop = mercY(latMax);
  const yBot = mercY(latMin);
  const height = Math.round((width * (yTop - yBot)) / toRad(lngMax - lngMin));
  const data = new Uint8ClampedArray(width * height * 4);
  const fade = 0.08; // frazione di bordo sfumata
  for (let row = 0; row < height; row++) {
    const lat = latFromMercY(yTop - ((row + 0.5) / height) * (yTop - yBot));
    const fyEdge = Math.min(row / height, 1 - row / height) / fade;
    for (let col = 0; col < width; col++) {
      const lng = lngMin + ((col + 0.5) / width) * (lngMax - lngMin);
      const px = skyPixel(sampleGrid(grid, grid.cloudPct[t], lat, lng), sampleGrid(grid, grid.precipMm[t], lat, lng));
      const edge = Math.min(1, fyEdge, Math.min(col / width, 1 - col / width) / fade);
      const i = (row * width + col) * 4;
      data[i] = px[0];
      data[i + 1] = px[1];
      data[i + 2] = px[2];
      data[i + 3] = Math.round(px[3] * edge);
    }
  }
  return { data, height };
}

/** Angoli per l'image source MapLibre: NO, NE, SE, SO come [lng, lat]. */
export const SKY_IMAGE_COORDINATES: [[number, number], [number, number], [number, number], [number, number]] = [
  [SKY_BOUNDS.lngMin, SKY_BOUNDS.latMax],
  [SKY_BOUNDS.lngMax, SKY_BOUNDS.latMax],
  [SKY_BOUNDS.lngMax, SKY_BOUNDS.latMin],
  [SKY_BOUNDS.lngMin, SKY_BOUNDS.latMin],
];
