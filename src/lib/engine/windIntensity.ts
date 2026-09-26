import type { RiskColor } from "@/lib/supabase/enums";

/**
 * Scala GENERICA di intensità vento per la mappa HOME — non è un giudizio di
 * sicurezza/surfabilità (quello vive nelle soglie per sport+livello in DB),
 * solo un colpo d'occhio orientativo su quanto tira vento in una zona. Il
 * brief non dà numeri per questa scala (dice solo "riusa i dati vento già
 * previsti"): soglie confermate con l'istruttore, fisse per tutti gli sport.
 * Il verde è diviso in due (scelto con l'utente, come per le onde): chiaro =
 * quasi calma (< 6 kt), scuro = brezza (6-12 kt).
 */
export type WindIntensityColor = "verde-chiaro" | RiskColor;

export function windIntensityColor(windSpeedKt: number): WindIntensityColor {
  if (windSpeedKt < 6) return "verde-chiaro";
  if (windSpeedKt < 12) return "verde";
  if (windSpeedKt < 20) return "giallo";
  return "rosso";
}
