import type { RiskColor } from "@/lib/supabase/enums";

// Parametri confermati con l'istruttore (il brief li lasciava aperti):
export const MIN_WINDOW_DURATION_MINUTES = 120;
export const EDGE_BUFFER_MINUTES = 15;
export const THRESHOLD_TOLERANCE = 0.05;

export type HourlyColorSample = {
  /** Ore da adesso (0-72), un campione per ora. */
  hourOffset: number;
  /**
   * Colore da usare per la scansione finestre — calcolato con
   * `evaluateThresholdWithTolerance`, NON il colore mostrato all'utente per
   * quell'ora, per evitare che un valore di poco oltre soglia spezzi la finestra.
   */
  color: RiskColor;
};

export type BestWindow = {
  /** Inizio finestra in ore da adesso, già al netto del buffer di 15min. */
  startHourOffset: number;
  /** Fine finestra in ore da adesso (esclusiva), già al netto del buffer di 15min. */
  endHourOffset: number;
  durationMinutes: number;
  sampleHourOffsets: number[];
};

/**
 * Trova i blocchi "buoni" nelle 0-72h: verde continuo, con giallo ammesso solo
 * come margine ai bordi (mai come core). Il rosso, o un buco nei dati (ore non
 * consecutive), interrompe sempre la ricerca.
 *
 * Quando un blocco giallo separa due gruppi di verde ("moato" tra due cluster),
 * viene assegnato come margine finale del gruppo precedente: i due cluster
 * restano due finestre distinte, mai fuse in una con giallo nel mezzo.
 *
 * Ogni campione orario rappresenta un'ora intera [hourOffset, hourOffset+1).
 * Un buffer di 15 minuti viene tagliato da ciascun bordo della finestra prima
 * di confrontarla con la durata minima di 2h — quindi servono almeno 3 campioni
 * consecutivi (3h - 30min = 150min ≥ 120min) per qualificarsi.
 */
export function findBestWindows(samples: HourlyColorSample[]): BestWindow[] {
  const sorted = [...samples].sort((a, b) => a.hourOffset - b.hourOffset);
  const windows: BestWindow[] = [];

  let current: HourlyColorSample[] = [];
  let pendingGiallo: HourlyColorSample[] = [];

  const hasVerde = (group: HourlyColorSample[]) => group.some((s) => s.color === "verde");

  const finalizeCurrent = () => {
    if (hasVerde(current)) {
      // Il giallo pendente qui è vera coda (nessun rosso/buco l'ha ancora
      // spezzato e non è seguito da altro verde): margine finale legittimo.
      current.push(...pendingGiallo);
      windows.push(buildWindow(current));
    }
    current = [];
    pendingGiallo = [];
  };

  for (let i = 0; i < sorted.length; i++) {
    const sample = sorted[i];
    const previous = sorted[i - 1];
    const isConsecutive = !previous || sample.hourOffset === previous.hourOffset + 1;

    if (!isConsecutive || sample.color === "rosso") {
      finalizeCurrent();
      if (sample.color === "rosso") continue;
    }

    if (sample.color === "verde") {
      if (pendingGiallo.length > 0 && hasVerde(current)) {
        // Verde dopo un moato giallo pendente → il moato chiude il cluster precedente.
        current.push(...pendingGiallo);
        pendingGiallo = [];
        windows.push(buildWindow(current));
        current = [sample];
      } else {
        // Estensione diretta del cluster verde corrente, oppure margine
        // iniziale (pendingGiallo qui è solo giallo di testa, current è vuoto).
        current.push(...pendingGiallo, sample);
        pendingGiallo = [];
      }
    } else {
      // giallo
      pendingGiallo.push(sample);
    }
  }

  finalizeCurrent();

  return windows.filter((w) => w.durationMinutes >= MIN_WINDOW_DURATION_MINUTES);
}

function buildWindow(group: HourlyColorSample[]): BestWindow {
  const hourOffsets = group.map((s) => s.hourOffset);
  const firstHour = Math.min(...hourOffsets);
  const lastHour = Math.max(...hourOffsets);

  const startHourOffset = firstHour + EDGE_BUFFER_MINUTES / 60;
  const endHourOffset = lastHour + 1 - EDGE_BUFFER_MINUTES / 60;
  const durationMinutes = (endHourOffset - startHourOffset) * 60;

  return {
    startHourOffset,
    endHourOffset,
    durationMinutes,
    sampleHourOffsets: hourOffsets,
  };
}
