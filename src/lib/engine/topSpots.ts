import type { RiskColor } from "@/lib/supabase/enums";
import type { SurfLevel } from "@/lib/home/surfLevel";
import { sunTimesForDay } from "./sunTimes";

/**
 * "Spot migliori" (scelte con l'utente, 30/12/2026): risponde a "vale la pena partire adesso,
 * da dove sono io?". Ogni spot è giudicato all'ORA DI ARRIVO, per il livello scelto, e solo
 * con la luce. Funzioni pure: niente rete, niente posizione salvata.
 *
 * Tutti i numeri qui sotto sono comodità (quale spot proporre prima), non sicurezza:
 * i semafori arrivano già calcolati dal motore di rischio e qui non cambiano mai.
 */

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const TOP_SPOTS_COUNT = 3;
/** Meno di così in acqua non vale il viaggio: lo spot non entra in classifica. */
export const MIN_USEFUL_MINUTES = 60;
/** Oltre questa durata, altre ore buone non aggiungono valore: una sessione non dura di più. */
export const MAX_SESSION_MINUTES = 180;
/** Quanto vale un minuto giallo rispetto a uno verde. */
export const YELLOW_VALUE = 0.5;
/** Minuti di mare buono "spesi" per ogni minuto di guida (sola andata). */
export const DRIVE_COST = 0.5;
/** Piano per l'alba: margine fisso (parcheggio, muta) più una quota del viaggio. */
export const DAWN_MARGIN_MINUTES = 15;
export const DAWN_MARGIN_DRIVE_SHARE = 0.1;

export type HourRisk = {
  /** null = dato mancante: mai un colore inventato. */
  colors: Record<SurfLevel, RiskColor | null>;
  /** Punteggio del motore di rischio per livello: più basso = migliore. */
  scores: Record<SurfLevel, number | null>;
  waveHeightM: number | null;
};

export type RankableSpot = {
  id: number;
  lat: number;
  lng: number;
  visibility?: "pubblico" | "nascosto";
  archived?: boolean;
};

/** Ore di previsione di uno spot: chiave = inizio dell'ora (ms UTC). */
export type SpotHours = ReadonlyMap<number, HourRisk>;

/** `strada` = tempo calcolato sulle strade; `stima` = solo distanza in linea d'aria. */
export type Drive = { kind: "strada"; minutes: number } | { kind: "stima"; minutes: number; km: number };

export type BestMoment = {
  startMs: number;
  endMs: number;
  color: "verde" | "giallo";
  /** L'arrivo cade già dentro questa finestra. */
  atArrival: boolean;
};

export type SpotOutlook = {
  spotId: number;
  drive: Drive | null;
  departMs: number;
  /** Quando si comincia: l'arrivo, oppure l'alba nel piano per l'alba. */
  arrivalMs: number;
  /** Semafori e onda a quell'ora (null = ora senza dati). */
  hour: HourRisk | null;
  sunriseMs: number;
  sunsetMs: number;
  /** Minuti di luce che restano all'arrivo; 0 = si arriva col buio. */
  lightMinutes: number;
  /** Fino a quando resta almeno del colore dell'arrivo, mai oltre il tramonto. Null se rosso, senza dati o buio. */
  goodUntilMs: number | null;
  /** Parte verde e poi continua gialla. */
  thenYellow: boolean;
  /** Minuti senza rosso tra arrivo e fine delle condizioni o tramonto, il primo dei due. */
  usefulMinutes: number;
  /** Valore della partenza (vedi `outlookScore`). */
  score: number;
  best: BestMoment | null;
};

const hourOf = (ms: number) => Math.floor(ms / HOUR) * HOUR;

/** Alba e tramonto (ms) del giorno UTC di `ms`: in Sardegna cadono sempre nello stesso giorno UTC. */
export function sunOfDay(lat: number, lng: number, ms: number): { sunriseMs: number; sunsetMs: number } {
  const sun = sunTimesForDay(lat, lng, new Date(ms).toISOString().slice(0, 10));
  return { sunriseMs: Date.parse(`${sun.sunrise}Z`), sunsetMs: Date.parse(`${sun.sunset}Z`) };
}

/**
 * Valore di una partenza, in "minuti di mare verde":
 *   minuti verdi + 0,5 × minuti gialli (solo i primi 180 utili) − 0,5 × minuti di guida.
 */
export function outlookScore(greenMinutes: number, yellowMinutes: number, driveMinutes: number): number {
  return greenMinutes + YELLOW_VALUE * yellowMinutes - DRIVE_COST * driveMinutes;
}

/** Giudizio di uno spot per un livello, cominciando a `arrivalMs`. */
export function outlookAt(
  spot: RankableSpot,
  hours: SpotHours,
  level: SurfLevel,
  arrivalMs: number,
  departMs: number,
  drive: Drive | null,
  bestUntilMs = departMs + DAY,
): SpotOutlook {
  const { sunriseMs, sunsetMs } = sunOfDay(spot.lat, spot.lng, arrivalMs);
  const light = arrivalMs >= sunriseMs && arrivalMs < sunsetMs;
  const hour = hours.get(hourOf(arrivalMs)) ?? null;
  const first = hour?.colors[level] ?? null;

  let useful = 0;
  let green = 0;
  let yellow = 0;
  let goodUntilMs: number | null = null;
  let thenYellow = false;
  for (let t = arrivalMs; light && t < sunsetMs; ) {
    const color = hours.get(hourOf(t))?.colors[level] ?? null;
    if (color === null || color === "rosso") break;
    const end = Math.min(hourOf(t) + HOUR, sunsetMs);
    const minutes = (end - t) / MINUTE;
    const counted = Math.max(0, Math.min(minutes, MAX_SESSION_MINUTES - useful));
    if (color === "verde") green += counted;
    else yellow += counted;
    useful += minutes;
    if (first === "verde" && color === "giallo") thenYellow = true;
    // dopo un verde diventato giallo il "buono fino a" non si allunga più
    if (!thenYellow) goodUntilMs = end;
    t = end;
  }

  return {
    spotId: spot.id,
    drive,
    departMs,
    arrivalMs,
    hour,
    sunriseMs,
    sunsetMs,
    lightMinutes: light ? Math.floor((sunsetMs - arrivalMs) / MINUTE) : 0,
    goodUntilMs,
    thenYellow,
    usefulMinutes: Math.floor(useful),
    score: outlookScore(green, yellow, drive?.minutes ?? 0),
    best: bestMoment(spot, hours, level, arrivalMs, bestUntilMs),
  };
}

/** Partendo a `departMs`: arrivo dopo la guida, o subito se la guida non si conosce. */
export function outlookFrom(
  spot: RankableSpot,
  hours: SpotHours,
  level: SurfLevel,
  departMs: number,
  drive: Drive | null,
): SpotOutlook {
  return outlookAt(spot, hours, level, departMs + (drive?.minutes ?? 0) * MINUTE, departMs, drive);
}

/**
 * Momento migliore da `fromMs` a `untilMs`: il tratto più lungo di ore intere di luce del
 * colore migliore disponibile (verde se c'è, altrimenti giallo; a parità il primo).
 */
export function bestMoment(
  spot: RankableSpot,
  hours: SpotHours,
  level: SurfLevel,
  fromMs: number,
  untilMs: number,
): BestMoment | null {
  const runs: { startMs: number; endMs: number; color: "verde" | "giallo" }[] = [];
  for (let h = hourOf(fromMs); h < untilMs; h += HOUR) {
    const { sunriseMs, sunsetMs } = sunOfDay(spot.lat, spot.lng, h);
    const color = hours.get(h)?.colors[level] ?? null;
    if (h < sunriseMs || h + HOUR > sunsetMs || color === null || color === "rosso") continue;
    const last = runs[runs.length - 1];
    if (last && last.endMs === h && last.color === color) last.endMs = h + HOUR;
    else runs.push({ startMs: h, endMs: h + HOUR, color });
  }
  const color = runs.some((r) => r.color === "verde") ? "verde" : "giallo";
  const best = runs
    .filter((r) => r.color === color)
    .reduce<(typeof runs)[number] | null>((a, r) => (!a || r.endMs - r.startMs > a.endMs - a.startMs ? r : a), null);
  // all'alba l'ora del sorgere non è intera: la finestra parte dall'ora dopo ma è la stessa
  const atArrival =
    !!best && fromMs < best.endMs && best.startMs - fromMs < HOUR && hours.get(hourOf(fromMs))?.colors[level] === best.color;
  return best && { ...best, atArrival };
}

/** Spot che possono comparire: mai archiviati né nascosti, in nessuna modalità. */
export function visibleSpots<S extends RankableSpot>(spots: readonly S[]): S[] {
  return spots.filter((s) => !s.archived && s.visibility !== "nascosto");
}

const COLOR_RANK: Record<RiskColor, number> = { verde: 0, giallo: 1, rosso: 2 };

export type Ranking = {
  /** `adesso` = si parte ora; `alba` = col buio o senza luce utile, piano per l'alba dopo. */
  mode: "adesso" | "alba";
  top: SpotOutlook[];
  /** Nessun risultato col filtro di guida scelto, ma più lontano sì. */
  moreFarther: boolean;
  /** Nel piano per l'alba, quando sorge il sole. */
  sunriseMs: number | null;
};

export type RankOptions = {
  level: SurfLevel;
  departMs: number;
  /** null = posizione non disponibile: classifica dell'isola, senza guida. */
  driveOf: ((spot: RankableSpot) => Drive | null) | null;
  maxDriveMinutes: number | null;
  count?: number;
};

/**
 * Classifica. Mai un rosso (né un dato mancante) per il livello scelto; mai uno spot dove si
 * arriva col buio o con meno di MIN_USEFUL_MINUTES utili.
 * - Con la posizione: valore della partenza (`outlookScore`), poi punteggio del motore.
 * - Senza: l'ordine di sempre, prima i verdi, poi chi resta buono più a lungo, poi il punteggio.
 * Se nessuno spot raggiungibile ha abbastanza luce, piano per l'alba successiva.
 */
export function rankTopSpots(
  spots: readonly RankableSpot[],
  hoursBySpot: ReadonlyMap<number, SpotHours>,
  { level, departMs, driveOf, maxDriveMinutes, count = TOP_SPOTS_COUNT }: RankOptions,
): Ranking {
  const all = visibleSpots(spots).flatMap((spot) => {
    const drive = driveOf ? driveOf(spot) : null;
    // con la posizione, uno spot senza strada (serve un traghetto) non si può confrontare
    if (driveOf && !drive) return [];
    return [{ spot, drive, hours: hoursBySpot.get(spot.id) ?? new Map<number, HourRisk>() }];
  });
  const near = all.filter((c) => maxDriveMinutes === null || !c.drive || c.drive.minutes <= maxDriveMinutes);

  const usable = (o: SpotOutlook) => o.goodUntilMs !== null && o.usefulMinutes >= MIN_USEFUL_MINUTES;
  const compare = (a: SpotOutlook, b: SpotOutlook) => {
    const engine = (o: SpotOutlook) => o.hour?.scores[level] ?? Number.POSITIVE_INFINITY;
    const color = (o: SpotOutlook) => COLOR_RANK[o.hour!.colors[level]!];
    const good = (o: SpotOutlook) => o.goodUntilMs! - o.arrivalMs;
    const first = driveOf ? b.score - a.score : color(a) - color(b) || good(b) - good(a);
    return first || (engine(a) === engine(b) ? 0 : engine(a) - engine(b)) || a.spotId - b.spotId;
  };

  const leaving = (list: typeof all) => list.map((c) => outlookFrom(c.spot, c.hours, level, departMs, c.drive));
  const dawn = (list: typeof all) => list.map((c) => dawnOutlook(c.spot, c.hours, level, departMs, c.drive));
  const nearNow = leaving(near);
  // Senza spot nel filtro la luce si giudica su tutta l'isola: non è il buio a mancare.
  const lightPool = near.length > 0 ? nearNow : leaving(all);
  const mode = lightPool.some((o) => o.lightMinutes >= MIN_USEFUL_MINUTES) || all.length === 0 ? "adesso" : "alba";

  const pick = (list: SpotOutlook[]) => list.filter(usable).sort(compare);
  const top = pick(mode === "adesso" ? nearNow : dawn(near)).slice(0, count);
  const sunriseMs = mode === "alba" ? dawn(all)[0].sunriseMs : null;
  const moreFarther =
    top.length === 0 && near.length < all.length && pick(mode === "adesso" ? leaving(all) : dawn(all)).length > 0;
  return { mode, top, moreFarther, sunriseMs };
}

/**
 * Piano per l'alba successiva a `departMs`: in acqua al sorgere del sole, con l'ora di
 * partenza a ritroso (guida + margine, arrotondata ai 5 minuti prima). Se ormai è tardi per
 * arrivare all'alba si parte subito e si comincia all'arrivo.
 */
export function dawnOutlook(
  spot: RankableSpot,
  hours: SpotHours,
  level: SurfLevel,
  departMs: number,
  drive: Drive | null,
): SpotOutlook {
  const driveMs = (drive?.minutes ?? 0) * MINUTE;
  const today = sunOfDay(spot.lat, spot.lng, departMs);
  const sunriseMs =
    departMs + driveMs < today.sunriseMs ? today.sunriseMs : sunOfDay(spot.lat, spot.lng, departMs + DAY).sunriseMs;
  const marginMs = drive ? DAWN_MARGIN_MINUTES * MINUTE + DAWN_MARGIN_DRIVE_SHARE * driveMs : 0;
  const step = 5 * MINUTE;
  const ideal = Math.floor((sunriseMs - driveMs - marginMs) / step) * step;
  const leaveMs = drive ? Math.max(departMs, ideal) : departMs;
  return outlookAt(spot, hours, level, Math.max(sunriseMs, leaveMs + driveMs), leaveMs, drive, departMs + DAY);
}
