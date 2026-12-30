import type { PipelineMarine } from "./openDataMarine";
import { pipelineTimes, type PipelineWeather } from "./openDataWeather";

/**
 * Controllo di validità a fine giro della pipeline: decide se i dati sono
 * buoni abbastanza da far partire il ping al dead man's switch (healthchecks.io).
 * Non tocca semafori né motore: serve solo a non confondere "giro riuscito"
 * con "giro riuscito con dati vuoti o vecchi".
 */
export const HEALTH_LIMITS = {
  /** Età massima della corsa ICON-2I (o, se manca, ECMWF) rispetto a ora. */
  maxRunAgeHours: 24,
  /** Ore minime di previsione in ciascun file. */
  minHours: 120,
  /** Finestra, da ora in avanti, su cui si misura la copertura. */
  coverageWindowHours: 24,
  /** Quota minima di valori presenti nella finestra (vento e onda, celle degli spot). */
  minCoverage: 0.9,
  windKt: [0, 100],
  waveHeightM: [0, 15],
  swellPeriodS: [0, 25],
  seaTemperatureC: [5, 35],
} as const;

/**
 * `problems`: giro da buttare, non si scrive niente e resta in linea l'ultimo giro buono.
 * `warnings`: giro DEGRADATO, dati validi ma incompleti o di riserva: si pubblicano, e vanno
 * sempre segnalati (log, allarme, interfaccia).
 */
export type HealthResult = { ok: boolean; problems: string[]; warnings: string[] };

const MARINE_PARTS: Record<string, string> = {
  correnti: "correnti (Copernicus)",
  temperatura: "temperatura dell'acqua (Copernicus)",
  wam: "ECMWF WAM (accordo sulle onde)",
  mappa: "onde dell'area larga della mappa (Copernicus)",
};

/** "YYYYMMDDHH" (formato delle corse in pipeline/weather.py) → ms UTC, NaN se non valido. */
function runToMs(run: string | undefined): number {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})$/.exec(run ?? "");
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4]) : NaN;
}

/** `values` assente = serie che quel punto non ha (i punti "grid:" del mare hanno solo altezza e direzione). */
function outOfRange(
  values: (number | null)[] | undefined,
  [min, max]: readonly [number, number] | readonly number[],
): number {
  return (values ?? []).filter((v) => v != null && (!Number.isFinite(v) || v < min || v > max)).length;
}

export function checkPipelineHealth(weather: PipelineWeather, marine: PipelineMarine, now: Date): HealthResult {
  const L = HEALTH_LIMITS;
  const problems: string[] = [];

  // bollettino recente
  // la più recente tra le fonti presenti: se ICON-2I è caduta valgono ICON-EU e ECMWF
  const newest = Math.max(
    ...(["icon2i", "iconeu", "ecmwf"] as const).map((s) => {
      const ms = runToMs(weather.runs?.[s] ?? undefined);
      return Number.isNaN(ms) ? -Infinity : ms;
    }),
  );
  if (!Number.isFinite(newest)) problems.push("nessuna corsa meteo riconoscibile (icon2i/iconeu/ecmwf)");
  else if (now.getTime() - newest > L.maxRunAgeHours * 3_600_000)
    problems.push(`bollettino meteo vecchio: corsa ${new Date(newest).toISOString().slice(0, 13)}Z`);

  // durata della previsione
  if (!(weather.hours >= L.minHours)) problems.push(`meteo: solo ${weather.hours} ore (minimo ${L.minHours})`);
  if (!(marine.hours >= L.minHours)) problems.push(`mare: solo ${marine.hours} ore (minimo ${L.minHours})`);

  // celle degli spot (cron) presenti
  const wCells = Object.keys(weather.points ?? {}).filter((k) => k.startsWith("cell:"));
  const mCells = Object.keys(marine.points ?? {}).filter((k) => k.startsWith("cell:"));
  if (wCells.length === 0) problems.push("meteo: nessuna cella degli spot");
  if (mCells.length === 0) problems.push("mare: nessuna cella degli spot");

  // copertura nelle prossime ore
  function coverage(
    data: Pick<PipelineWeather, "t0" | "hours">,
    cells: string[],
    series: (key: string) => (number | null)[],
  ): number {
    const times = pipelineTimes(data);
    const from = times.findIndex((t) => Date.parse(`${t}:00Z`) >= now.getTime() - 3_600_000);
    if (from < 0 || cells.length === 0) return 0;
    let present = 0;
    let total = 0;
    for (const key of cells) {
      const slice = series(key).slice(from, from + L.coverageWindowHours);
      total += L.coverageWindowHours;
      present += slice.filter((v) => v != null && Number.isFinite(v)).length;
    }
    return present / total;
  }
  const windCov = coverage(weather, wCells, (k) => weather.points[k].windKt);
  const waveCov = coverage(marine, mCells, (k) => marine.points[k].waveHeightM);
  if (windCov < L.minCoverage) problems.push(`vento: ${Math.round(windCov * 100)}% di valori nelle prossime ${L.coverageWindowHours} h`);
  if (waveCov < L.minCoverage) problems.push(`onde: ${Math.round(waveCov * 100)}% di valori nelle prossime ${L.coverageWindowHours} h`);

  // valori assurdi (tutti i punti, mappa compresa)
  const count = (label: string, bad: number) => bad > 0 && problems.push(`${label}: ${bad} valori fuori dai limiti`);
  let badWind = 0, badWave = 0, badPeriod = 0, badSea = 0;
  for (const p of Object.values(weather.points ?? {})) badWind += outOfRange(p.windKt, L.windKt);
  for (const p of Object.values(marine.points ?? {})) {
    badWave += outOfRange(p.waveHeightM, L.waveHeightM);
    badPeriod += outOfRange(p.swellWavePeriodS, L.swellPeriodS);
    badSea += outOfRange(p.seaTemperatureC, L.seaTemperatureC);
  }
  count("vento (kt)", badWind);
  count("altezza onda (m)", badWave);
  count("periodo (s)", badPeriod);
  count("temperatura del mare (°C)", badSea);

  const warnings = (weather.degraded ?? []).map((s) => `fonte meteo ${s} caduta: dati di riserva da altri modelli`);
  // una fonte che risponde ma con una corsa vecchia non è "tutto regolare"
  for (const [source, run] of Object.entries(weather.runs ?? {})) {
    if (now.getTime() - runToMs(run ?? undefined) > L.maxRunAgeHours * 3_600_000) warnings.push(`fonte meteo ${source} ferma alla corsa ${run}`);
  }
  for (const part of marine.degraded ?? []) warnings.push(`mare senza ${MARINE_PARTS[part] ?? part}`);
  warnings.push(...(marine.notices ?? []));
  return { ok: problems.length === 0, problems, warnings };
}
