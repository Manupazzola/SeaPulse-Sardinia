import type { RiskColor, SeaCondition } from "@/lib/supabase/enums";
import type { WindClassification } from "@/types/engine";

export type SummaryPhraseInput = {
  seaCondition: SeaCondition;
  waveHeightM: number;
  windSpeedKt: number;
  windClassification: WindClassification;
  /** Colore della sola variabile vento (non l'aggregato, uguale per tutti i
   *  livelli): serve solo per l'addon onshore forte. */
  windColor: RiskColor;
  /** Se nota, appesa sempre in coda (brief); omessa se il trend non è ancora disponibile. */
  trend?: "crescita" | "calo";
  /** Nuvole/pioggia: campi opzionali, non solo per dato mancante ma anche per
   *  il gate freemium (vedi featureGates.ts) — il chiamante li omette del
   *  tutto quando la funzione non è sbloccata, niente frase aggiunta. */
  cloudCoverPct?: number | null;
  /** Pioggia prevista nell'ora, mm. */
  precipitationMm?: number | null;
};

/** Sotto quest'altezza il mare si descrive come piatto: stessa soglia del
 *  livello onde in mappa (lì niente simbolo sotto 0.2 m). */
const FLAT_SEA_MAX_M = 0.2;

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

/**
 * Pioggia prevista nell'ora (mm), soglie d'intensità meteorologiche usuali:
 * debole < 2,5 mm/h, moderata < 7,6, oltre forte. Sotto 0,1 mm non si dice.
 * (Prima era la probabilità %: i dati aperti deterministici non la danno.)
 */
function rainFragment(mm: number): string | null {
  if (mm < 0.1) return null;
  if (mm < 2.5) return "pioggia debole";
  if (mm < 7.6) return "pioggia moderata";
  return "pioggia forte";
}

function buildSkyClause(
  cloudCoverPct: number | null,
  precipitationMm: number | null,
): string | null {
  const parts = [
    cloudCoverPct !== null ? cloudFragment(cloudCoverPct) : null,
    precipitationMm !== null ? rainFragment(precipitationMm) : null,
  ].filter((p): p is string => p !== null);
  if (parts.length === 0) return null;
  const joined = parts.join(", ");
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}

/**
 * Frase oggettiva sul mare, UGUALE per tutti i livelli: la scheda spot mostra
 * due semafori (Beginner e Surfer) e il giudizio sta lì, quindi la frase non
 * dipende più dal colore — descrive solo onda, vento e cielo.
 *
 * Nata dai template del brief (sezione "Frase riassuntiva automatica", "in
 * fase di validazione, possono essere affinati"), senza la parte di giudizio
 * ("Condizioni ideali.", "Solo esperti."...) già tolta prima su richiesta
 * dell'utente perché ridondante col semaforo.
 */
export function buildSummaryPhrase(input: SummaryPhraseInput): string {
  const h = roundHeight(input.waveHeightM);
  const strongOnshore = input.windClassification === "onshore" && input.windColor !== "verde";
  const wind = `vento ${roundSpeed(input.windSpeedKt)}kt ${input.windClassification}${strongOnshore ? " forte" : ""}`;
  let base: string;
  if (input.waveHeightM < FLAT_SEA_MAX_M) {
    base = input.seaCondition === "vetroso" ? "Mare piatto e a specchio." : `Mare quasi piatto, ${wind}.`;
  } else if (input.seaCondition === "vetroso") {
    base = `Onda ${h}m a specchio, vento quasi assente.`;
  } else if (input.seaCondition === "organizzato") {
    base = `Onda ${h}m pulita, ${wind}.`;
  } else if (input.seaCondition === "parzialmente_organizzato") {
    base = `Onda ${h}m un po' mossa, ${wind}.`;
  } else {
    base = `Onda ${h}m disordinata, ${wind}.`;
  }

  // Onda vera + onshore forte: si dice che la rovina (sul mare piatto non c'è niente da rovinare).
  if (strongOnshore && input.waveHeightM >= FLAT_SEA_MAX_M && input.seaCondition !== "vetroso") {
    base = `${base.replace(/\.$/, "")}, che ne penalizza la qualità.`;
  }

  if (input.trend) {
    base = `${base} In ${input.trend} nelle prossime ore.`;
  }

  if (input.cloudCoverPct != null || input.precipitationMm != null) {
    const sky = buildSkyClause(input.cloudCoverPct ?? null, input.precipitationMm ?? null);
    if (sky) base = `${base} ${sky}.`;
  }

  return base;
}
