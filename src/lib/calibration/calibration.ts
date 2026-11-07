/**
 * Diario di calibrazione (solo admin): scale del percepito e piccole utilità pure.
 * Scale decise dall'autore (istruttore) il 02/11/2026; tenerle allineate ai CHECK
 * di supabase/migrations/0021_calibration_log.sql e 0022_calibration_period_models.sql.
 */
import type { RiskColor } from "@/lib/supabase/enums";

/** Onda percepita: metri a passi di 0,25 da 0 a 3, più "3+". */
export const WAVE_STEPS_M: readonly number[] = Array.from({ length: 13 }, (_, i) => i * 0.25);
export const WAVE_OVER_MAX = "3+" as const;
export type WaveChoice = number | typeof WAVE_OVER_MAX;

export type PeriodBand = "corto" | "medio" | "lungo" | "non_so";
export const PERIOD_BANDS: readonly { code: PeriodBand; label: string }[] = [
  { code: "corto", label: "Corto <7 s" },
  { code: "medio", label: "Medio 7–10 s" },
  { code: "lungo", label: "Lungo >10 s" },
  { code: "non_so", label: "Non so" },
];

/** Periodo misurato col cronometro: limiti del CHECK di 0022 (solo contro tocchi sbagliati). */
export const PERIOD_MIN_S = 2;
export const PERIOD_MAX_S = 25;

/**
 * Periodo medio dai tocchi "Cresta" (ms, in ordine): tempo tra la prima e l'ultima cresta
 * diviso il numero di intervalli, a un decimale. Null con meno di due creste o fuori 2–25 s.
 */
export function periodFromCrests(crestsMs: readonly number[]): number | null {
  if (crestsMs.length < 2) return null;
  const s = (crestsMs[crestsMs.length - 1] - crestsMs[0]) / 1000 / (crestsMs.length - 1);
  const rounded = Math.round(s * 10) / 10;
  if (!Number.isFinite(rounded) || rounded < PERIOD_MIN_S || rounded > PERIOD_MAX_S) return null;
  return rounded;
}

/** Fascia della scala dell'autore: corto < 7 s, medio 7–10 s, lungo > 10 s. */
export function bandForPeriod(s: number): Exclude<PeriodBand, "non_so"> {
  if (s < 7) return "corto";
  if (s <= 10) return "medio";
  return "lungo";
}

export type WindBand = "0-5" | "5-10" | "10-15" | "15-20" | "20-25" | "25+";
export const WIND_BANDS: readonly WindBand[] = ["0-5", "5-10", "10-15", "15-20", "20-25", "25+"];

export type WindRelative = "offshore" | "cross_off" | "cross" | "cross_on" | "onshore";
export const WIND_RELATIVE: readonly { code: WindRelative; label: string }[] = [
  { code: "offshore", label: "Offshore" },
  { code: "cross_off", label: "Cross-off" },
  { code: "cross", label: "Cross" },
  { code: "cross_on", label: "Cross-on" },
  { code: "onshore", label: "Onshore" },
];

export type SeaQuality = "vetroso" | "organizzato" | "mosso" | "disordinato";
export const SEA_QUALITY: readonly { code: SeaQuality; label: string }[] = [
  { code: "vetroso", label: "Vetroso" },
  { code: "organizzato", label: "Organizzato" },
  { code: "mosso", label: "Mosso" },
  { code: "disordinato", label: "Disordinato" },
];

export const RISK_COLORS: readonly RiskColor[] = ["verde", "giallo", "rosso"];

/** Massimo di ore indietro per un'osservazione (la pulizia tiene 2 giorni di previsioni). */
export const MAX_HOURS_BACK = 48;
export const NOTE_MAX_CHARS = 500;

export type CalibrationDraft = {
  spotId: number | null;
  observedAt: Date;
  wave: WaveChoice | null;
  period: PeriodBand | null;
  /** Periodo misurato col cronometro (s); se c'è, `period` è la sua fascia. */
  periodS: number | null;
  wind: WindBand | null;
  windRelative: WindRelative | null;
  seaQuality: SeaQuality | null;
  colorBeginner: RiskColor | null;
  colorSurfer: RiskColor | null;
  note: string;
};

/** Riga da inserire in calibration_log (i campi model_* li scrive il trigger). */
export type CalibrationInsert = {
  spot_id: number;
  observed_at: string;
  wave_m: number | null;
  wave_over_max: boolean;
  period_band: PeriodBand | null;
  period_s: number | null;
  wind_band: WindBand | null;
  wind_relative: WindRelative | null;
  sea_quality: SeaQuality | null;
  my_color_beginner: RiskColor;
  my_color_surfer: RiskColor;
  note: string | null;
};

/**
 * Cosa manca per salvare (vuoto = si può salvare). Obbligatori: spot, onda, vento e i
 * due colori: senza questi il confronto col modello non dice niente. Periodo, direzione
 * del vento, qualità e nota restano facoltativi per stare nei 60 secondi.
 */
export function missingFields(d: CalibrationDraft, now: Date = new Date()): string[] {
  const out: string[] = [];
  if (d.spotId === null) out.push("spot");
  if (d.wave === null) out.push("onda");
  if (d.wind === null) out.push("vento");
  if (d.colorBeginner === null) out.push("colore Beginner");
  if (d.colorSurfer === null) out.push("colore Surfer");
  const ageMs = now.getTime() - d.observedAt.getTime();
  if (Number.isNaN(ageMs) || ageMs < -5 * 60_000) out.push("ora (nel futuro)");
  else if (ageMs > MAX_HOURS_BACK * 3_600_000) out.push(`ora (più di ${MAX_HOURS_BACK} h fa)`);
  if (d.note.length > NOTE_MAX_CHARS) out.push("nota troppo lunga");
  return out;
}

export function toInsert(d: CalibrationDraft, now: Date = new Date()): CalibrationInsert | null {
  if (missingFields(d, now).length > 0) return null;
  const note = d.note.trim();
  return {
    spot_id: d.spotId!,
    observed_at: d.observedAt.toISOString(),
    wave_m: d.wave === WAVE_OVER_MAX ? 3 : d.wave,
    wave_over_max: d.wave === WAVE_OVER_MAX,
    period_band: d.periodS !== null ? bandForPeriod(d.periodS) : d.period,
    period_s: d.periodS,
    wind_band: d.wind,
    wind_relative: d.windRelative,
    sea_quality: d.seaQuality,
    my_color_beginner: d.colorBeginner!,
    my_color_surfer: d.colorSurfer!,
    note: note === "" ? null : note,
  };
}

/** "0,75 m", "3+ m": come l'autore ha scelto, mai arrotondato. */
export function formatWave(waveM: number | null, overMax: boolean): string {
  if (waveM === null) return "—";
  if (overMax) return "3+ m";
  return `${waveM.toLocaleString("it-IT", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} m`;
}

/** Distanza in km in linea d'aria (haversine). */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Spot più vicino alla posizione (null se la lista è vuota). La posizione non si salva. */
export function nearestSpot<T extends { id: number; lat: number; lng: number }>(
  spots: readonly T[],
  pos: { lat: number; lng: number },
): { spot: T; km: number } | null {
  let best: { spot: T; km: number } | null = null;
  for (const s of spots) {
    const km = distanceKm(pos.lat, pos.lng, s.lat, s.lng);
    if (!best || km < best.km) best = { spot: s, km };
  }
  return best;
}

/** Confronto colore istruttore/modello: uguale, modello più prudente o meno prudente. */
export type ColorComparison = "uguale" | "modello_piu_prudente" | "modello_meno_prudente" | "manca_modello";
const SEVERITY: Record<RiskColor, number> = { verde: 0, giallo: 1, rosso: 2 };
export function compareColors(mine: RiskColor, model: RiskColor | null): ColorComparison {
  if (model === null) return "manca_modello";
  if (model === mine) return "uguale";
  return SEVERITY[model] > SEVERITY[mine] ? "modello_piu_prudente" : "modello_meno_prudente";
}

/**
 * Ingresso segnato sul posto (spot + ora) da completare dopo: vive solo nel browser del
 * telefono, non nel DB. Scade come il modulo, dopo MAX_HOURS_BACK ore.
 */
export type PendingEntry = { spotId: number; observedAt: Date };
export const PENDING_ENTRY_KEY = "seapulse.calibration.pending";

export function serializePending(p: PendingEntry): string {
  return JSON.stringify({ spotId: p.spotId, observedAt: p.observedAt.toISOString() });
}

/** Legge l'ingresso salvato; null se assente o rovinato (la scadenza la dice `pendingHoursLeft`). */
export function parsePending(raw: string | null): PendingEntry | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null) return null;
    const { spotId, observedAt } = v as { spotId?: unknown; observedAt?: unknown };
    if (typeof spotId !== "number" || !Number.isInteger(spotId) || typeof observedAt !== "string") return null;
    const d = new Date(observedAt);
    return Number.isNaN(d.getTime()) ? null : { spotId, observedAt: d };
  } catch {
    return null;
  }
}

/** Giorno d'ingresso: 0 = oggi, 1 = ieri, 2 = l'altro ieri (giorni del telefono). */
export type EntryDay = 0 | 1 | 2;
const ENTRY_DAY_LABELS: Record<EntryDay, string> = { 0: "Oggi", 1: "Ieri", 2: "L'altro ieri" };

/**
 * Giorni proponibili per "Sono entrato…": quelli che hanno ancora almeno un minuto dentro
 * le MAX_HOURS_BACK ore (oltre, la previsione di quell'ora è già stata cancellata).
 * Con 48 h: oggi e ieri sempre; l'altro ieri vale solo dall'ora di adesso in poi
 * (`entryTime` rifiuta le ore prima).
 */
export function entryDayOptions(now: Date = new Date()): { day: EntryDay; label: string }[] {
  const oldest = now.getTime() - MAX_HOURS_BACK * 3_600_000;
  return ([0, 1, 2] as EntryDay[])
    .filter((day) => {
      const endOfDay = new Date(now);
      endOfDay.setDate(endOfDay.getDate() - day);
      endOfDay.setHours(23, 59, 0, 0);
      return endOfDay.getTime() >= oldest;
    })
    .map((day) => ({ day, label: ENTRY_DAY_LABELS[day] }));
}

export type EntryTime =
  | { ok: true; at: Date }
  | { ok: false; reason: "illeggibile" | "futuro" | "troppo_vecchio" };

/**
 * "Sono entrato [oggi/ieri/l'altro ieri] alle HH:MM" (ora del telefono). Il giorno lo
 * sceglie chi scrive: nessuno spostamento automatico. Rifiuta un'ora non ancora arrivata
 * (tolleranza 5 minuti) e una più vecchia di MAX_HOURS_BACK ore.
 */
export function entryTime(day: EntryDay, hhmm: string, now: Date = new Date()): EntryTime {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return { ok: false, reason: "illeggibile" };
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return { ok: false, reason: "illeggibile" };
  const d = new Date(now);
  d.setDate(d.getDate() - day);
  d.setHours(h, min, 0, 0);
  if (d.getTime() - now.getTime() > 5 * 60_000) return { ok: false, reason: "futuro" };
  if (now.getTime() - d.getTime() > MAX_HOURS_BACK * 3_600_000) return { ok: false, reason: "troppo_vecchio" };
  return { ok: true, at: d };
}

/** Valore per <input type="time"> nell'ora del telefono. */
export function toClockValue(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Ore intere rimaste per completarlo (0 = scaduto). */
export function pendingHoursLeft(p: PendingEntry, now: Date = new Date()): number {
  const leftMs = p.observedAt.getTime() + MAX_HOURS_BACK * 3_600_000 - now.getTime();
  return leftMs <= 0 ? 0 : Math.ceil(leftMs / 3_600_000);
}

/** Valore per <input type="datetime-local"> nell'ora del telefono. */
export function toLocalInputValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
