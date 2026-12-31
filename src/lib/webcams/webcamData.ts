/**
 * Lettura e controllo di `data/webcams.json` (unica fonte di "Cam nelle vicinanze") e
 * calcolo delle differenze con il DB. Funzioni pure: le usa `scripts/import-webcams.mts`.
 */
export const WEBCAMS_JSON_PATH = "data/webcams.json";
/** Solo queste si importano: le altre ("permesso da chiedere", "da evitare") restano fuori. */
export const IMPORTABLE_CATEGORY = "link esterno";
export const MAX_DISTANCE_KM = 30;

export type WebcamCoverage = "diretta" | "vicina indicativa";

/** Riga della tabella `webcams`, senza id e data di modifica. */
export type WebcamRow = {
  codice: string;
  nome: string;
  proprietario: string;
  url: string;
  lat: number | null;
  lng: number | null;
  tipo: string;
  frequenza: string;
  note_legali: string;
  termini_url: string;
  verificato_il: string;
};

export type WebcamLink = {
  spotName: string;
  spotSlug: string;
  webcam: string;
  distanza_km: number;
  copertura: WebcamCoverage;
  nota_mare: string;
};

export type WebcamData = {
  webcams: WebcamRow[];
  links: WebcamLink[];
  /** Cam lasciate fuori, con i loro collegamenti, e perché. */
  discarded: { codice: string; reason: string; links: number }[];
  /** Con anche un solo errore non si scrive niente. */
  errors: string[];
};

type Raw = Record<string, unknown>;

const TYPES = ["video_live", "immagine"];
const COVERAGES: string[] = ["diretta", "vicina indicativa"] satisfies WebcamCoverage[];
const REQUIRED = ["nome", "proprietario", "url", "tipo", "frequenza", "note_legali", "termini_url", "verificato_il"] as const;

const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const isHttps = (v: unknown) => isText(v) && URL.canParse(v) && new URL(v).protocol === "https:";
/** Coordinata facoltativa: assente = null, presente ma fuori scala = undefined (errore). */
function coordinate(v: unknown, max: number): number | null | undefined {
  if (v === undefined || v === null) return null;
  return typeof v === "number" && Math.abs(v) <= max ? v : undefined;
}

/** Una cam incompleta o non importabile si scarta (con i suoi collegamenti); un dato sbagliato ferma tutto. */
export function parseWebcamData(json: unknown): WebcamData {
  const root = (json ?? {}) as { webcams?: unknown; collegamenti?: unknown };
  const out: WebcamData = { webcams: [], links: [], discarded: [], errors: [] };
  if (!Array.isArray(root.webcams) || !Array.isArray(root.collegamenti)) {
    out.errors.push("Mancano gli elenchi «webcams» e «collegamenti».");
    return out;
  }
  const rawLinks = root.collegamenti as Raw[];
  const codes = new Set<string>();
  const urls = new Set<string>();

  (root.webcams as Raw[]).forEach((w, i) => {
    const codice = w.codice;
    if (!isText(codice)) {
      out.errors.push(`webcams, riga ${i + 1}: codice mancante`);
      return;
    }
    if (codes.has(codice)) {
      out.errors.push(`${codice}: codice ripetuto`);
      return;
    }
    codes.add(codice);
    const discard = (reason: string) =>
      out.discarded.push({ codice, reason, links: rawLinks.filter((l) => l.webcam === codice).length });

    if (w.categoria !== IMPORTABLE_CATEGORY) return discard(`categoria «${String(w.categoria ?? "assente")}»`);
    const missing = REQUIRED.filter((field) => !isText(w[field]));
    if (missing.length > 0) return discard(`incompleta: ${missing.join(", ")}`);

    const lat = coordinate(w.lat, 90);
    const lng = coordinate(w.lng, 180);
    const problems = [
      !isHttps(w.url) && "url non https",
      !isHttps(w.termini_url) && "termini_url non https",
      urls.has(w.url as string) && "url ripetuto",
      !TYPES.includes(w.tipo as string) && `tipo non ammesso «${w.tipo}»`,
      (lat === undefined || lng === undefined) && "coordinate fuori scala",
      !/^\d{4}-\d{2}-\d{2}$/.test(w.verificato_il as string) && "verificato_il non è una data",
    ].filter((p) => p !== false);
    if (problems.length > 0) {
      out.errors.push(...problems.map((p) => `${codice}: ${p}`));
      return;
    }
    urls.add(w.url as string);
    out.webcams.push({
      codice,
      nome: w.nome as string,
      proprietario: w.proprietario as string,
      url: w.url as string,
      lat: lat ?? null,
      lng: lng ?? null,
      tipo: w.tipo as string,
      frequenza: w.frequenza as string,
      note_legali: w.note_legali as string,
      termini_url: w.termini_url as string,
      verificato_il: w.verificato_il as string,
    });
  });

  const discarded = new Set(out.discarded.map((d) => d.codice));
  const pairs = new Set<string>();
  rawLinks.forEach((l, i) => {
    if (discarded.has(l.webcam as string)) return;
    const row = `collegamenti, riga ${i + 1}`;
    const pair = `${l.codice_spot} → ${l.webcam}`;
    const km = l.distanza_km;
    const problems = [
      !(isText(l.spot) && isText(l.codice_spot) && isText(l.nota_mare)) && "campi mancanti",
      !codes.has(l.webcam as string) && `cam inesistente «${l.webcam}»`,
      !(typeof km === "number" && km >= 0 && km <= MAX_DISTANCE_KM) && `distanza non ammessa «${km}»`,
      !COVERAGES.includes(l.copertura as string) && `copertura non ammessa «${l.copertura}»`,
      pairs.has(pair) && "collegamento ripetuto",
    ].filter((p) => p !== false);
    pairs.add(pair);
    if (problems.length > 0) {
      out.errors.push(...problems.map((p) => `${row}: ${p}`));
      return;
    }
    out.links.push({
      spotName: l.spot as string,
      spotSlug: l.codice_spot as string,
      webcam: l.webcam as string,
      distanza_km: km as number,
      copertura: l.copertura as WebcamCoverage,
      nota_mare: l.nota_mare as string,
    });
  });
  return out;
}

export type DbSpot = { id: number; slug: string; name: string; visibility: string; archived_at: string | null };

/** Collegamenti agli spot del DB. Archiviati e nascosti si saltano: si conta quanti, mai quali. */
export function resolveSpotLinks(links: WebcamLink[], spots: DbSpot[]) {
  const bySlug = new Map(spots.map((s) => [s.slug, s]));
  const errors: string[] = [];
  const resolved: (WebcamLink & { spotId: number })[] = [];
  let notPublic = 0;
  for (const link of links) {
    const spot = bySlug.get(link.spotSlug);
    if (!spot) errors.push(`spot inesistente nel DB: ${link.spotSlug}`);
    else if (spot.archived_at !== null || spot.visibility !== "pubblico") notPublic += 1;
    else if (spot.name !== link.spotName) errors.push(`${link.spotSlug}: nel file «${link.spotName}», nel DB «${spot.name}»`);
    else resolved.push({ ...link, spotId: spot.id });
  }
  return { resolved, notPublic, errors };
}

export type Diff<T> = { added: T[]; changed: T[]; removed: T[] };

/** Cosa cambia tra le righe volute e quelle nel DB: due volte lo stesso file ⇒ niente. */
export function diffRows<T extends object>(wanted: T[], current: T[], key: (row: T) => string): Diff<T> {
  const currentByKey = new Map(current.map((r) => [key(r), r]));
  const wantedKeys = new Set(wanted.map(key));
  const same = (a: T, b: T) => (Object.keys(a) as (keyof T)[]).every((k) => a[k] === b[k]);
  return {
    added: wanted.filter((r) => !currentByKey.has(key(r))),
    changed: wanted.filter((r) => {
      const now = currentByKey.get(key(r));
      return now !== undefined && !same(r, now);
    }),
    removed: current.filter((r) => !wantedKeys.has(key(r))),
  };
}
