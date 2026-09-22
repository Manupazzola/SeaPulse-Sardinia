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
  /** Nuvole/pioggia: campi opzionali, non solo per dato mancante ma anche per
   *  il gate freemium (vedi featureGates.ts) — il chiamante li omette del
   *  tutto quando la funzione non è sbloccata, niente frase aggiunta. */
  cloudCoverPct?: number | null;
  precipitationProbabilityPct?: number | null;
};

function roundHeight(m: number): string {
  return m.toFixed(1).replace(/\.0$/, "");
}

function roundSpeed(kt: number): string {
  return Math.round(kt).toString();
}

/** Sotto la soglia non vale la pena dirlo: cielo sereno/pioggia trascurabile
 *  sono il caso "di base" piacevole, menzionarli sempre sarebbe rumore. */
function cloudFragment(pct: number): string | null {
  if (pct < 20) return null;
  if (pct < 70) return "cielo nuvoloso";
  return "cielo molto nuvoloso";
}

function rainFragment(pct: number): string | null {
  if (pct < 15) return null;
  if (pct < 40) return "pioggia poco probabile";
  if (pct < 70) return "pioggia possibile";
  return "pioggia probabile";
}

function buildSkyClause(
  cloudCoverPct: number | null,
  precipitationProbabilityPct: number | null,
): string | null {
  const parts = [
    cloudCoverPct !== null ? cloudFragment(cloudCoverPct) : null,
    precipitationProbabilityPct !== null ? rainFragment(precipitationProbabilityPct) : null,
  ].filter((p): p is string => p !== null);
  if (parts.length === 0) return null;
  const joined = parts.join(", ");
  return joined.charAt(0).toUpperCase() + joined.slice(1);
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
 *
 * Ogni template del brief aveva una seconda frase di commento ("Condizioni
 * ideali.", "Va bene per allenarsi.", "Solo esperti."...) — tolta su
 * richiesta esplicita dell'utente: ridondante col semaforo/badge già
 * visibile nella scheda, resta solo la descrizione fattuale dell'onda.
 */
export function buildSummaryPhrase(input: SummaryPhraseInput): string {
  let base: string;

  if (input.color === "verde") {
    if (input.seaCondition === "vetroso") {
      base = "Mare a specchio, vento quasi assente.";
    } else if (input.seaCondition === "organizzato") {
      base = `Onda ${roundHeight(input.waveHeightM)}m pulita, vento ${roundSpeed(input.windSpeedKt)}kt ${input.windClassification}.`;
    } else {
      base = "Onda buona ma un po' mossa dal vento.";
    }
  } else if (input.color === "giallo") {
    if (input.seaCondition === "vetroso" || input.seaCondition === "organizzato") {
      base = "Onda piccola ma pulita.";
    } else {
      base = "Condizioni mediocri, il vento sta disturbando l'onda.";
    }
  } else {
    if (!input.vetoTriggered) {
      base = "Mare piatto, oggi non c'è abbastanza onda.";
    } else if (input.seaCondition === "vetroso" || input.seaCondition === "organizzato") {
      base = "Onda grande ma pulita.";
    } else {
      base = "Onda grande e mare disordinato.";
    }
  }

  if (input.windClassification === "onshore" && input.windColor !== "verde") {
    base = `${base.replace(/\.$/, "")}, ma il vento onshore forte ne penalizza la qualità.`;
  }

  if (input.trend) {
    base = `${base} In ${input.trend} nelle prossime ore.`;
  }

  if (input.cloudCoverPct != null || input.precipitationProbabilityPct != null) {
    const sky = buildSkyClause(input.cloudCoverPct ?? null, input.precipitationProbabilityPct ?? null);
    if (sky) base = `${base} ${sky}.`;
  }

  return base;
}
