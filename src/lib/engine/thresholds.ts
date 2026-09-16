import type { ThresholdBand, ThresholdEvaluation } from "@/types/engine";

function bandMatches(value: number, band: ThresholdBand): boolean {
  const minOk =
    band.minValue === null ||
    (band.minInclusive ? value >= band.minValue : value > band.minValue);
  const maxOk =
    band.maxValue === null ||
    (band.maxInclusive ? value <= band.maxValue : value < band.maxValue);
  return minOk && maxOk;
}

/**
 * Colora una variabile in base alle bande lette da `thresholds` (sport+livello+
 * variabile). Le soglie sono dati, non logica hardcoded: qui c'è solo il
 * meccanismo di matching, i numeri vivono nel DB.
 *
 * Lancia un errore se nessuna banda copre il valore: significa un buco nei dati
 * di soglia, non un valore da colorare a caso (principio "mai un dato falso
 * spacciato per vero" esteso alla correttezza del motore).
 */
export function evaluateThreshold(
  value: number,
  bands: ThresholdBand[],
): ThresholdEvaluation {
  const match = bands.find((band) => bandMatches(value, band));
  if (!match) {
    throw new Error(`Nessuna banda di soglia copre il valore ${value}`);
  }
  return { color: match.color, isVeto: match.isVeto };
}

/**
 * Come `evaluateThreshold`, ma allarga ogni confine di banda di `tolerance`
 * (frazione, es. 0.05 = 5%) per renderlo più difficile da superare. Serve SOLO
 * alla scansione "finestra migliore del giorno" (src/lib/engine/bestWindow.ts):
 * un valore di poco oltre una soglia non deve spezzare una finestra di bel
 * tempo. Non va mai usata per il colore mostrato all'utente per una singola ora.
 *
 * Vale solo per variabili non-negative (vento, onda, corrente, ...): allargare
 * un confine significa qui sempre spostarlo più in alto, mai invertirne il segno.
 */
export function evaluateThresholdWithTolerance(
  value: number,
  bands: ThresholdBand[],
  tolerance: number,
): ThresholdEvaluation {
  const widenedBands = bands.map((band) => ({
    ...band,
    minValue: band.minValue === null ? null : band.minValue * (1 + tolerance),
    maxValue: band.maxValue === null ? null : band.maxValue * (1 + tolerance),
  }));
  return evaluateThreshold(value, widenedBands);
}
