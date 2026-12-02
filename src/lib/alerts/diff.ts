import { ALERT_ON_CANCEL } from "./rules";
import { hourStart, type AlertColor, type AlertWindow } from "./windows";

const HOUR_MS = 3_600_000;

/** Finestra già segnalata a un utente per uno spot (registro degli avvisi). */
export type SentWindow = {
  id: number;
  startMs: number;
  endMs: number;
  color: AlertColor;
};

export type AlertEvent =
  /** Finestra nuova. */
  | { kind: "new"; window: AlertWindow }
  /** Finestra già segnalata gialla che ora ha del verde. */
  | { kind: "upgrade"; window: AlertWindow }
  /** Finestra già segnalata che non c'è più (con dati completi: non per un buco nei dati). */
  | { kind: "cancel"; window: SentWindow };

export type AlertDiff = {
  /** Da notificare, in ordine di tempo. */
  events: AlertEvent[];
  /** Finestre da aggiungere al registro. */
  inserts: AlertWindow[];
  /**
   * Finestre del registro da riallineare (si spostano di un'ora da un giro
   * all'altro: restano la stessa). `color` è il migliore GIÀ SEGNALATO, non
   * quello di adesso: verde → giallo → verde non manda un secondo "ora è verde".
   */
  updates: { id: number; window: AlertWindow; color: AlertColor }[];
  /** Finestre del registro da chiudere: annullate, o fuse in un'altra. */
  closes: number[];
};

const overlaps = (a: { startMs: number; endMs: number }, b: { startMs: number; endMs: number }) =>
  a.startMs < b.endMs && b.startMs < a.endMs;

/**
 * Cosa dire a UN utente per UNO spot dopo un giro della pipeline.
 *
 * - Una finestra che si sovrappone a una già segnalata è la STESSA finestra
 *   (la previsione la sposta di un'ora o la allunga): niente nuovo avviso,
 *   solo il registro riallineato. Se era gialla e ora ha del verde: "ora è verde".
 * - Una finestra senza nessuna già segnalata: avviso nuovo.
 * - Una già segnalata, non ancora finita, senza più nessuna finestra sopra:
 *   annullata, ma SOLO se tutte le sue ore future hanno i dati (`knownHours`):
 *   un buco nei dati non è un peggioramento, e non si annuncia (mai un dato
 *   falso spacciato per vero). Nel dubbio resta nel registro, senza avviso.
 *
 * `knownHours`: inizio (ms UTC) delle ore con il semaforo di ENTRAMBI i livelli.
 */
export function diffAlertWindows({
  current,
  sent,
  knownHours,
  nowMs,
}: {
  current: readonly AlertWindow[];
  sent: readonly SentWindow[];
  knownHours: ReadonlySet<number>;
  nowMs: number;
}): AlertDiff {
  const from = hourStart(nowMs);
  const open = sent.filter((s) => s.endMs > from);
  const diff: AlertDiff = { events: [], inserts: [], updates: [], closes: [] };
  const matched = new Set<number>();

  for (const window of current) {
    const same = open.filter((s) => overlaps(s, window));
    if (same.length === 0) {
      diff.events.push({ kind: "new", window });
      diff.inserts.push(window);
      continue;
    }
    const [keep, ...merged] = same;
    for (const s of same) matched.add(s.id);
    const wasGreen = same.some((s) => s.color === "verde");
    const color: AlertColor = wasGreen ? "verde" : window.color;
    // uguale a com'era: niente da riscrivere
    const unchanged = keep.startMs === window.startMs && keep.endMs === window.endMs && keep.color === color;
    if (!unchanged) diff.updates.push({ id: keep.id, window, color });
    // due finestre segnalate ora unite in una: si tiene la prima, le altre si chiudono senza avviso
    diff.closes.push(...merged.map((s) => s.id));
    if (window.color === "verde" && !wasGreen) diff.events.push({ kind: "upgrade", window });
  }

  for (const s of open) {
    if (matched.has(s.id)) continue;
    if (!futureHoursKnown(s, from, knownHours)) continue;
    diff.closes.push(s.id);
    if (ALERT_ON_CANCEL) diff.events.push({ kind: "cancel", window: s });
  }

  diff.events.sort((a, b) => a.window.startMs - b.window.startMs);
  return diff;
}

function futureHoursKnown(s: SentWindow, from: number, knownHours: ReadonlySet<number>): boolean {
  for (let h = Math.max(s.startMs, from); h < s.endMs; h += HOUR_MS) {
    if (!knownHours.has(h)) return false;
  }
  return true;
}
