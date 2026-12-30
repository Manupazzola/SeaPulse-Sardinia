import type { Drive } from "@/lib/engine/topSpots";

/**
 * Tempi di guida SENZA servizi esterni: `public/drive-times.json` contiene i minuti da una
 * griglia di punti della Sardegna a ogni spot pubblico, calcolati una volta sulle strade di
 * OpenStreetMap (`scripts/build-drive-times.py`). Il telefono scarica la tabella uguale per
 * tutti e cerca da solo la propria riga: la posizione non esce mai dal dispositivo.
 * I tempi sono senza traffico né soste.
 */
export const DRIVE_TIMES_URL = "/drive-times.json";

export type DriveTableFile = {
  /** Data dell'estratto OpenStreetMap. */
  osm: string;
  lat0: number;
  lng0: number;
  stepLat: number;
  stepLng: number;
  rows: number;
  cols: number;
  /** Minuti per unità di un byte. */
  unitMin: number;
  /** slug → un byte per punto della griglia (base64, riga per riga); 255 = nessuna strada. */
  spots: Record<string, string>;
};

export type DriveTable = Omit<DriveTableFile, "spots"> & { spots: ReadonlyMap<string, Uint8Array> };

export type LatLng = { lat: number; lng: number };

const NO_ROAD = 255;

/**
 * Solo per il ripiego: velocità media IN LINEA D'ARIA, un po' sotto la mediana misurata
 * sulla tabella (50 km/h, la stampa scripts/build-drive-times.py). Serve a ordinare, non si mostra mai come tempo di guida.
 */
export const STRAIGHT_LINE_KMH = 45;

/** Riquadro della Sardegna: fuori, i tempi di guida non hanno senso. */
const SARDINIA = { south: 38.8, north: 41.35, west: 8.1, east: 9.9 };

export function isInSardinia({ lat, lng }: LatLng): boolean {
  return lat >= SARDINIA.south && lat <= SARDINIA.north && lng >= SARDINIA.west && lng <= SARDINIA.east;
}

export function decodeDriveTable(file: DriveTableFile): DriveTable {
  const size = file.rows * file.cols;
  const spots = new Map<string, Uint8Array>();
  for (const [slug, text] of Object.entries(file.spots)) {
    const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    if (bytes.length !== size) throw new Error(`Tabella dei tempi di guida rovinata: ${slug}`);
    spots.set(slug, bytes);
  }
  if (spots.size === 0) throw new Error("Tabella dei tempi di guida vuota");
  return { ...file, spots };
}

let cached: Promise<DriveTable> | null = null;

/** Una sola richiesta per apertura dell'app; se fallisce, la prossima apertura del pannello riprova. */
export function loadDriveTable(fetchImpl: typeof fetch = fetch): Promise<DriveTable> {
  cached ??= fetchImpl(DRIVE_TIMES_URL, { signal: AbortSignal.timeout(8_000) })
    .then(async (res) => {
      if (!res.ok) throw new Error(`Tempi di guida non disponibili (${res.status})`);
      return decodeDriveTable((await res.json()) as DriveTableFile);
    })
    .catch((error) => {
      cached = null;
      throw error;
    });
  return cached;
}

/**
 * Minuti di guida da `from` allo spot: media dei 4 punti della griglia attorno, pesata con la
 * vicinanza. Contano solo i punti collegati tra loro via terra: vicino a La Maddalena la media
 * mescolerebbe isola e terraferma, e verrebbero "5 minuti" dove serve un traghetto.
 * Null = spot non in tabella o nessuna strada da qui.
 */
export function roadMinutes(table: DriveTable, from: LatLng, slug: string): number | null {
  const values = table.spots.get(slug);
  if (!values) return null;
  const y = (from.lat - table.lat0) / table.stepLat;
  const x = (from.lng - table.lng0) / table.stepLng;
  const corners = [[0, 0], [0, 1], [1, 0], [1, 1]]
    .map(([dr, dc]) => ({ r: Math.floor(y) + dr, c: Math.floor(x) + dc }))
    .filter(({ r, c }) => r >= 0 && c >= 0 && r < table.rows && c < table.cols)
    .map(({ r, c }) => ({
      index: r * table.cols + c,
      weight: (1 - Math.abs(y - r)) * (1 - Math.abs(x - c)),
      land: reachable(table, r * table.cols + c),
    }))
    // punti in mare o senza strade: nessuno spot raggiungibile
    .filter(({ weight, land }) => weight > 0 && land.includes("1"))
    .sort((a, b) => b.weight - a.weight);
  const same = corners.filter(({ land }) => land === corners[0].land);
  if (same.length === 0 || values[same[0].index] === NO_ROAD) return null;
  const weights = same.reduce((sum, c) => sum + c.weight, 0);
  return Math.round(same.reduce((sum, c) => sum + values[c.index] * table.unitMin * c.weight, 0) / weights);
}

/** Quali spot si raggiungono via terra da un punto ("1101…"): uguale per punti sulla stessa terra. */
function reachable(table: DriveTable, index: number): string {
  let out = "";
  for (const values of table.spots.values()) out += values[index] === NO_ROAD ? "0" : "1";
  return out;
}

export function straightLineKm(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * Guida verso uno spot. Con la tabella: tempo su strada. Tabella non arrivata (`null`), o spot
 * troppo nuovo per esserci: solo la distanza in linea d'aria, dichiarata come stima.
 */
export function driveTo(table: DriveTable | null, from: LatLng, spot: LatLng & { slug: string }): Drive | null {
  if (table?.spots.has(spot.slug)) {
    const minutes = roadMinutes(table, from, spot.slug);
    return minutes === null ? null : { kind: "strada", minutes };
  }
  const km = straightLineKm(from, spot);
  return { kind: "stima", minutes: Math.round((km / STRAIGHT_LINE_KMH) * 60), km };
}
