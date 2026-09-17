import type { RiskColor, SeaCondition } from "@/lib/supabase/enums";
import type { WindClassification } from "@/types/engine";

export type SummaryPhraseInput = {
  color: RiskColor;
  /** true solo se il veto ("onda pericolosa") ha scattato — distingue rosso piatto da rosso pericoloso. */
  vetoTriggered: boolean;
  seaCondition: SeaCondition;
  waveHeightM: number;
  windSpeedKt: number;
  windClassification: WindClassification;
  /** Colore della sola variabile vento (non l'aggregato): serve solo per l'addon onshore forte. */
  windColor: RiskColor;
  /** Se nota, appesa sempre in coda (brief); omessa se il trend non è ancora disponibile. */
  trend?: "crescita" | "calo";
};

function roundHeight(m: number): string {
  return m.toFixed(1).replace(/\.0$/, "");
}

function roundSpeed(kt: number): string {
  return Math.round(kt).toString();
}

/**
 * Template dal brief (sezione "Frase riassuntiva automatica"), esplicitamente
 * "in fase di validazione, possono essere affinati" — due estensioni assunte
 * dove il brief lascia un buco:
 * - Giallo + vetroso/parzialmente_organizzato non hanno un template dedicato:
 *   vetroso raggruppato con "organizzato" (entrambi puliti), parzialmente
 *   organizzato con "mosso/disordinato" (entrambi già "sporcati" dal vento).
 * - Verde + parzialmente_organizzato/mosso/disordinato usa lo stesso template
 *   "un po' mossa dal vento" del brief (unico caso verde oltre a vetroso/
 *   organizzato, quindi cattura tutto ciò che resta).
 */
export function buildSummaryPhrase(input: SummaryPhraseInput): string {
  let base: string;

  if (input.color === "verde") {
    if (input.seaCondition === "vetroso") {
      base = "Mare a specchio, vento quasi assente. Condizioni ideali.";
    } else if (input.seaCondition === "organizzato") {
      base = `Onda ${roundHeight(input.waveHeightM)}m pulita, vento ${roundSpeed(input.windSpeedKt)}kt ${input.windClassification}. Buone condizioni.`;
    } else {
      base = "Onda buona ma un po' mossa dal vento. Si surfa bene comunque.";
    }
  } else if (input.color === "giallo") {
    if (input.seaCondition === "vetroso" || input.seaCondition === "organizzato") {
      base = "Onda piccola ma pulita. Va bene per allenarsi.";
    } else {
      base = "Condizioni mediocri, il vento sta disturbando l'onda.";
    }
  } else {
    if (!input.vetoTriggered) {
      base = "Mare piatto, oggi non c'è abbastanza onda.";
    } else if (input.seaCondition === "vetroso" || input.seaCondition === "organizzato") {
      base = "Onda grande ma pulita. Potente, solo esperti.";
    } else {
      base = "Onda grande e mare disordinato. Solo esperti.";
    }
  }

  if (input.windClassification === "onshore" && input.windColor !== "verde") {
    base = `${base.replace(/\.$/, "")}, ma il vento onshore forte ne penalizza la qualità.`;
  }

  if (input.trend) {
    base = `${base} In ${input.trend} nelle prossime ore.`;
  }

  return base;
}
