import type { RiskColor } from "@/lib/supabase/enums";
import type { WindClassification } from "@/types/engine";
import type { MessageKey } from "@/lib/i18n/t";

/**
 * Perché un rosso è rosso, quando la causa è il vento (testi approvati dall'autore, 12/11/2026).
 * È solo una parola in più sopra un rosso che c'è già: non cambia colori, soglie né finestre.
 *
 * Con i pesi e le soglie di oggi il rosso "da punteggio" (senza onda pericolosa, mare piatto,
 * periodo corto o tetto per spot) nasce solo con il vento rosso: è l'unico rosso che la scheda
 * mostrava senza spiegazione. Il colore del vento è quello delle soglie del DB, già usato per
 * la frase della scheda.
 *
 * Niente etichetta (null) quando:
 *  - il semaforo non è rosso o il vento non è rosso: non si dà una causa che non c'è;
 *  - non c'è niente da surfare (mare piatto, periodo corto): lì la causa è un'altra;
 *  - c'è già l'etichetta del tetto per spot (corrente forte).
 */
const WIND_REASON: Record<WindClassification, MessageKey> = {
  onshore: "risk.reason.windOnshore",
  offshore: "risk.reason.windOffshore",
  "cross-shore": "risk.reason.windCrossShore",
};

export function redWindReason(verdict: {
  color: RiskColor;
  nothingToSurf: string | null;
  capReason: string | null;
  windColor: RiskColor | null;
  windClassification: WindClassification | null;
}): MessageKey | null {
  if (verdict.color !== "rosso" || verdict.windColor !== "rosso") return null;
  if (verdict.nothingToSurf !== null || verdict.capReason !== null) return null;
  if (verdict.windClassification === null) return null;
  return WIND_REASON[verdict.windClassification];
}
