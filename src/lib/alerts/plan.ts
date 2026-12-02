import type { RiskColor } from "@/lib/supabase/enums";
import { SURF_LEVELS, type SurfLevel } from "@/lib/home/surfLevel";
import { diffAlertWindows, type AlertDiff, type SentWindow } from "./diff";
import { buildAlertMessage, type PushPayload } from "./message";
import { findAlertWindows, type AlertHour, type AlertWindow, type LevelColors } from "./windows";

/** Riga di forecast_risk (surf, per spot) come la legge notify.mts. */
export type RiskRow = {
  spot_id: number;
  level_code: string;
  forecast_time: string;
  color: RiskColor;
  is_missing: boolean;
};

export type AlertSpot = { id: number; name: string; slug: string; lat: number; lng: number };

export type SentRow = SentWindow & { userId: string; spotId: number };

/** Un utente, uno spot: cosa mandare e cosa scrivere nel registro. */
export type AlertTask = {
  userId: string;
  spotId: number;
  /** null = niente da notificare, solo il registro da riallineare. */
  payload: PushPayload | null;
  diff: AlertDiff;
};

const isLevel = (code: string): code is SurfLevel => (SURF_LEVELS as readonly string[]).includes(code);

/**
 * Ore per spot dalle righe di forecast_risk. Un'ora mancante (`is_missing`)
 * resta null per quel livello: mai un colore inventato. `known` = ore con i
 * semafori di entrambi i livelli (serve all'annullamento, diff.ts).
 */
export function hoursBySpot(rows: readonly RiskRow[]): Map<number, { hours: AlertHour[]; known: Set<number> }> {
  const bySpot = new Map<number, Map<number, LevelColors>>();
  for (const row of rows) {
    if (!isLevel(row.level_code)) continue;
    const timeMs = Date.parse(row.forecast_time);
    if (Number.isNaN(timeMs)) continue;
    const spot = bySpot.get(row.spot_id) ?? new Map<number, LevelColors>();
    bySpot.set(row.spot_id, spot);
    const colors = spot.get(timeMs) ?? { principiante: null, praticante: null };
    colors[row.level_code] = row.is_missing ? null : row.color;
    spot.set(timeMs, colors);
  }
  const out = new Map<number, { hours: AlertHour[]; known: Set<number> }>();
  for (const [spotId, byTime] of bySpot) {
    const hours = [...byTime].map(([timeMs, colors]) => ({ timeMs, colors }));
    const known = new Set(hours.filter((h) => SURF_LEVELS.every((l) => h.colors[l] !== null)).map((h) => h.timeMs));
    out.set(spotId, { hours, known });
  }
  return out;
}

/**
 * Cosa fare per ogni coppia utente–spot preferito (solo utenti con almeno
 * un dispositivo iscritto: gli altri non ricevono nulla e non finiscono nel
 * registro, così chi si iscrive dopo riceve le finestre in corso).
 *
 * Uno spot senza nessuna ora nei dati è saltato del tutto: nessun avviso
 * nuovo e nessun annullamento (un giro senza dati non è un peggioramento).
 */
export function planAlerts({
  favorites,
  subscribedUsers,
  spots,
  risk,
  sent,
  nowMs,
}: {
  favorites: readonly { userId: string; spotId: number }[];
  subscribedUsers: ReadonlySet<string>;
  spots: readonly AlertSpot[];
  risk: readonly RiskRow[];
  sent: readonly SentRow[];
  nowMs: number;
}): AlertTask[] {
  const spotById = new Map(spots.map((s) => [s.id, s]));
  const data = hoursBySpot(risk);
  const windowsBySpot = new Map<number, AlertWindow[]>();
  const tasks: AlertTask[] = [];

  for (const { userId, spotId } of favorites) {
    if (!subscribedUsers.has(userId)) continue;
    const spot = spotById.get(spotId);
    const spotData = data.get(spotId);
    if (!spot || !spotData) continue;

    let current = windowsBySpot.get(spotId);
    if (!current) {
      current = findAlertWindows(spotData.hours, spot, nowMs);
      windowsBySpot.set(spotId, current);
    }
    const mine = sent.filter((s) => s.userId === userId && s.spotId === spotId);
    const diff = diffAlertWindows({ current, sent: mine, knownHours: spotData.known, nowMs });
    if (diff.events.length + diff.inserts.length + diff.updates.length + diff.closes.length === 0) continue;
    tasks.push({ userId, spotId, payload: buildAlertMessage(spot, diff.events, nowMs), diff });
  }
  return tasks;
}
