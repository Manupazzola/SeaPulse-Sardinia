import { BOTTOM_TYPES } from "@/lib/engine/bottomMultiplier";
import { hasSpotLevelCap } from "@/lib/engine/spotLevelCap";

/**
 * Schede dei nuovi spot (31/10/2026, idea dell'autore): un file di testo per spot
 * in `COSE DA UMANO/Schede spot/`, righe "campo: valore", commenti con "#".
 * Qui la lettura e i controlli; la scrittura sul DB è in `scripts/add-spot.mts`.
 * Regola: un dato mancante o strano FERMA l'inserimento, mai un valore di ripiego.
 */

/** Riga di `spots` pronta per l'upsert (senza `grid_cell_id`, lo mette lo script). */
export type SpotSheetRow = {
  slug: string;
  name: string;
  lat: number;
  lng: number;
  bearing_deg: number;
  swell_window_label: string;
  swell_window_min_deg: number;
  swell_window_max_deg: number;
  swell_window_wraps: boolean;
  bottom_type: string;
  visibility: "pubblico" | "nascosto";
  notes: string | null;
  has_asinara_shielding: boolean;
  macro_zone: "nord" | "sud" | "est" | "ovest";
  webcam_url: string | null;
  webcam_fonte: string | null;
};

export type SpotSheetResult = { ok: true; row: SpotSheetRow; sources: string | null } | { ok: false; errors: string[] };

const FIELDS = [
  "nome",
  "codice",
  "latitudine",
  "longitudine",
  "macro_zona",
  "orientamento_costa_gradi",
  "swell_direzioni_etichetta",
  "swell_da_gradi",
  "swell_a_gradi",
  "fondale",
  "schermatura_asinara",
  "visibilita",
  "note",
  "pericoli_particolari",
  "webcam_url",
  "webcam_fonte",
  "fonti_usate",
] as const;
type Field = (typeof FIELDS)[number];

/** Rettangolo largo attorno alla Sardegna: fuori è quasi certamente un errore di battitura. */
const SARDINIA = { latMin: 38.8, latMax: 41.4, lngMin: 8.0, lngMax: 9.9 };

const FIELD_LINE = /^([a-z_]+)\s*:(.*)$/;
const SECTION_LINE = /^(\d+\.\s|[-=]{3,}\s*$)/;

/** "campo: valore" → mappa. Le righe di testo sotto un campo (non commenti) si aggiungono al suo valore. */
function readFields(text: string): { values: Partial<Record<Field, string>>; errors: string[] } {
  const values: Partial<Record<Field, string>> = {};
  const errors: string[] = [];
  let current: Field | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const field = FIELD_LINE.exec(line);
    if (field) {
      const name = field[1] as Field;
      if (!FIELDS.includes(name)) {
        errors.push(`campo sconosciuto "${field[1]}" (errore di battitura?)`);
        current = null;
        continue;
      }
      if (values[name] !== undefined) errors.push(`campo "${name}" scritto due volte`);
      values[name] = field[2].trim();
      current = name;
      continue;
    }
    if (SECTION_LINE.test(line)) {
      current = null;
      continue;
    }
    if (current) values[current] = `${values[current]} ${line}`.trim();
  }
  return { values, errors };
}

function isUnknown(value: string | undefined): boolean {
  return value === undefined || value === "" || /^non so\.?$/i.test(value);
}

function parseNumber(value: string): number | null {
  const n = Number(value.replace(",", ".").replace(/°$/, "").trim());
  return Number.isFinite(n) ? n : null;
}

export function parseSpotSheet(text: string): SpotSheetResult {
  const { values: v, errors } = readFields(text);

  const required = (field: Field): string | null => {
    const value = v[field];
    if (isUnknown(value)) {
      errors.push(`manca "${field}"`);
      return null;
    }
    return value!;
  };
  const optional = (field: Field): string | null => (isUnknown(v[field]) ? null : v[field]!);
  const number = (field: Field, min: number, max: number, maxInclusive = true): number | null => {
    const raw = required(field);
    if (raw === null) return null;
    const n = parseNumber(raw);
    if (n === null || n < min || (maxInclusive ? n > max : n >= max)) {
      errors.push(`"${field}" non valido: "${raw}" (atteso un numero tra ${min} e ${max})`);
      return null;
    }
    return n;
  };
  const choice = <T extends string>(field: Field, options: readonly T[], aliases: Record<string, T> = {}): T | null => {
    const raw = required(field);
    if (raw === null) return null;
    const key = raw.toLowerCase();
    const found = options.find((o) => o === key) ?? aliases[key];
    if (!found) errors.push(`"${field}" non valido: "${raw}" (scegli tra: ${options.join(" / ")})`);
    return found ?? null;
  };

  const name = required("nome");
  const slug = required("codice");
  if (slug !== null && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    errors.push(`"codice" non valido: "${slug}" (solo minuscole, numeri e trattini)`);
  }

  const lat = number("latitudine", SARDINIA.latMin, SARDINIA.latMax);
  const lng = number("longitudine", SARDINIA.lngMin, SARDINIA.lngMax);
  const macroZone = choice("macro_zona", ["nord", "sud", "est", "ovest"] as const);

  const bearing = number("orientamento_costa_gradi", 0, 360, false);
  if (bearing !== null && !Number.isInteger(bearing)) {
    errors.push(`"orientamento_costa_gradi" deve essere un numero intero di gradi: "${v.orientamento_costa_gradi}"`);
  }
  const swellLabel = required("swell_direzioni_etichetta");
  const swellFrom = number("swell_da_gradi", 0, 360, false);
  const swellToRaw = number("swell_a_gradi", 0, 360);
  // 360 e 0 sono lo stesso nord: si salva 360 solo come fine di un settore che non passa per lo 0.
  const swellTo = swellToRaw === 0 ? 360 : swellToRaw;
  if (swellFrom !== null && swellTo !== null && swellFrom === swellTo) {
    errors.push(`settore swell vuoto: da ${swellFrom} a ${swellTo}`);
  }
  const wraps = swellFrom !== null && swellTo !== null && swellFrom > swellTo;

  const bottom = choice("fondale", BOTTOM_TYPES);
  const shielding = choice("schermatura_asinara", ["sì", "no"] as const, { si: "sì" });
  const visibility = choice("visibilita", ["pubblico", "nascosto"] as const);

  // Pericoli particolari: diventano un "tetto" del semaforo, che oggi sta nel codice
  // (spotLevelCap.ts). Finché non c'è, lo spot non entra: mostrerebbe un verde sbagliato.
  const dangers = required("pericoli_particolari");
  if (dangers !== null && !/^nessun[oa]\.?$/i.test(dangers) && slug !== null && !hasSpotLevelCap(slug)) {
    errors.push(
      `"pericoli_particolari" compilato ma lo spot non ha ancora la regola nel motore (spotLevelCap.ts): chiedi a Claude di aggiungerla, poi rilancia`,
    );
  }

  const webcamUrl = optional("webcam_url");
  if (webcamUrl !== null && !/^https:\/\//.test(webcamUrl)) {
    errors.push(`"webcam_url" deve iniziare con https://: "${webcamUrl}"`);
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    row: {
      slug: slug!,
      name: name!,
      lat: lat!,
      lng: lng!,
      bearing_deg: bearing!,
      swell_window_label: swellLabel!,
      swell_window_min_deg: swellFrom!,
      swell_window_max_deg: swellTo!,
      swell_window_wraps: wraps,
      bottom_type: bottom!,
      visibility: visibility!,
      notes: optional("note"),
      has_asinara_shielding: shielding === "sì",
      macro_zone: macroZone!,
      webcam_url: webcamUrl,
      webcam_fonte: optional("webcam_fonte"),
    },
    sources: optional("fonti_usate"),
  };
}

/** Cella della griglia dello spot: arrotondamento a 0,1° (come le celle del seed). */
export function gridCellFor(lat: number, lng: number): { lat: number; lng: number } {
  return { lat: Math.round(lat * 10) / 10, lng: Math.round(lng * 10) / 10 };
}
