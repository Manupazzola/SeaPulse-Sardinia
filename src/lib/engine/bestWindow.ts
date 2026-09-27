import type { RiskColor } from "@/lib/supabase/enums";

// Parametri confermati con l'istruttore (il brief li lasciava aperti):
export const MIN_WINDOW_DURATION_MINUTES = 120;
export const EDGE_BUFFER_MINUTES = 15;
export const THRESHOLD_TOLERANCE = 0.05;
/** Ore gialle ammesse come margine per lato (scelto con l'utente, 2026-09-26):
 *  senza un tetto, 3 ore verdi in mezzo a una giornata gialla diventavano
 *  una "finestra" di quasi due giorni. */
export const MAX_YELLOW_MARGIN_HOURS = 1;

export type HourlyColorSample = {
  /** Ore da adesso (0-7 giorni), un campione per ora. */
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
 * Trova i blocchi "buoni" nei prossimi 7 giorni: verde continuo, con giallo ammesso solo
 * come margine ai bordi (mai come core), al massimo MAX_YELLOW_MARGIN_HOURS
 * per lato. Il rosso, o un buco nei dati (ore non consecutive), interrompe
 * sempre la ricerca.
 *
 * Quando un blocco giallo separa due gruppi di verde ("moato" tra due cluster),
 * il suo margine va al gruppo precedente come coda: i due cluster restano due
 * finestre distinte, mai fuse in una con giallo nel mezzo.
 *
 * Ogni campione orario rappresenta un'ora intera [hourOffset, hourOffset+1).
 * Un buffer di 15 minuti viene tagliato da ciascun bordo della finestra prima
 * di confrontarla con la durata minima di 2h — quindi servono almeno 3 campioni
 * consecutivi (3h - 30min = 150min ≥ 120min) per qualificarsi.
 */
export function findBestWindows(samples: HourlyColorSample[]): BestWindow[] {
  const sorted = [...samples].sort((a, b) => a.hourOffset - b.hourOffset);

  // Tratti continui senza rosso né buchi.
  const runs: HourlyColorSample[][] = [];
  for (let i = 0; i < sorted.length; i++) {
    const sample = sorted[i];
    const previous = sorted[i - 1];
    const isConsecutive = !!previous && sample.hourOffset === previous.hourOffset + 1;
    if (sample.color === "rosso") continue;
    if (!isConsecutive || previous.color === "rosso" || runs.length === 0) runs.push([]);
    runs[runs.length - 1].push(sample);
  }

  const windows: BestWindow[] = [];
  for (const run of runs) {
    let i = 0;
    let isFirstCluster = true;
    while (i < run.length) {
      if (run[i].color !== "verde") {
        i++;
        continue;
      }
      let end = i;
      while (end + 1 < run.length && run[end + 1].color === "verde") end++;

      // Testa solo per il primo cluster del tratto: il giallo prima degli
      // altri è un moato, già preso come coda dal cluster precedente.
      let start = i;
      if (isFirstCluster) {
        while (start > 0 && i - start < MAX_YELLOW_MARGIN_HOURS && run[start - 1].color === "giallo") start--;
      }
      let tail = end;
      while (tail + 1 < run.length && tail - end < MAX_YELLOW_MARGIN_HOURS && run[tail + 1].color === "giallo") {
        tail++;
      }

      windows.push(buildWindow(run.slice(start, tail + 1)));
      isFirstCluster = false;
      i = end + 1;
    }
  }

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
