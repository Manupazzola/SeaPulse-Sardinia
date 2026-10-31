import type { RiskColor, SeaCondition } from "@/lib/supabase/enums";
import type { WindClassification } from "@/types/engine";
import { t, type MessageKey } from "@/lib/i18n/t";

export type SummaryPhraseInput = {
  seaCondition: SeaCondition;
  waveHeightM: number;
  windSpeedKt: number;
  windClassification: WindClassification;
  /** Colore della sola variabile vento (non l'aggregato, uguale per tutti i
   *  livelli): serve solo per gli avvisi onshore e offshore forte. */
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

/** Sotto la soglia non vale la pena dirlo: cielo sereno/pioggia trascurabile
 *  sono il caso "di base" piacevole, menzionarli sempre sarebbe rumore. */
function cloudFragment(pct: number): MessageKey | null {
  if (pct < 20) return null;
  if (pct < 70) return "summary.sky.nuvoloso";
  return "summary.sky.moltoNuvoloso";
}

/**
 * Pioggia prevista nell'ora (mm), soglie d'intensità meteorologiche usuali:
 * debole < 2,5 mm/h, moderata < 7,6, oltre forte. Sotto 0,1 mm non si dice.
 * (Prima era la probabilità %: i dati aperti deterministici non la danno.)
 */
function rainFragment(mm: number): MessageKey | null {
  if (mm < 0.1) return null;
  if (mm < 2.5) return "summary.rain.debole";
  if (mm < 7.6) return "summary.rain.moderata";
  return "summary.rain.forte";
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function buildSkyClause(
  cloudCoverPct: number | null,
  precipitationMm: number | null,
): string | null {
  const parts = [
    cloudCoverPct !== null ? cloudFragment(cloudCoverPct) : null,
    precipitationMm !== null ? rainFragment(precipitationMm) : null,
  ]
    .filter((k): k is MessageKey => k !== null)
    .map((k) => t(k));
  if (parts.length === 0) return null;
  const [a, b] = parts;
  return capitalize(b === undefined ? t("summary.sky.one", { a }) : t("summary.sky.two", { a, b }));
}

/**
 * Pezzo sul vento. Due casi speciali, solo quando il vento è giallo o rosso
 * per le soglie del DB (nessun numero nuovo):
 * - onshore forte su onda vera: si dice che ne penalizza la qualità;
 * - offshore ROSSO (31/10/2026, ok dell'autore): spinge verso il largo, conta
 *   sia per la qualità dell'onda sia per chi è in acqua. Anche col mare piatto.
 */
function windFragment(input: SummaryPhraseInput, realWave: boolean): string {
  const speed = Math.round(input.windSpeedKt);
  if (input.windClassification === "offshore" && input.windColor === "rosso") {
    return t("summary.wind.offshoreStrong", { speed });
  }
  if (input.windClassification === "onshore" && input.windColor !== "verde") {
    return t(realWave ? "summary.wind.onshoreStrongPenalty" : "summary.wind.onshoreStrong", { speed });
  }
  return t("summary.wind", { speed, direction: t(`wind.${input.windClassification}`) });
}

/**
 * Frase oggettiva sul mare, UGUALE per tutti i livelli: la scheda spot mostra
 * due semafori (Beginner e Surfer) e il giudizio sta lì, quindi la frase non
 * dipende dal colore del semaforo — descrive solo onda, vento e cielo.
 *
 * Nata dai template del brief (sezione "Frase riassuntiva automatica"), senza
 * la parte di giudizio ("Condizioni ideali.", "Solo esperti."...): il
 * significato del colore ("condizioni adatte", mai "sicuro") è accanto al
 * semaforo. Testi in `src/lib/i18n/it.ts`.
 */
export function buildSummaryPhrase(input: SummaryPhraseInput): string {
  const height = input.waveHeightM;
  let base: string;
  if (height < FLAT_SEA_MAX_M) {
    base =
      input.seaCondition === "vetroso"
        ? t("summary.flatGlassy")
        : t("summary.flat", { wind: windFragment(input, false) });
  } else if (input.seaCondition === "vetroso") {
    base = t("summary.glassy", { height });
  } else {
    const key =
      input.seaCondition === "organizzato"
        ? "summary.organizzato"
        : input.seaCondition === "parzialmente_organizzato"
          ? "summary.parzialmente_organizzato"
          : "summary.disordinato";
    base = t(key, { height, wind: windFragment(input, true) });
  }

  if (input.trend) {
    base = `${base} ${t(`summary.trend.${input.trend}`)}`;
  }

  if (input.cloudCoverPct != null || input.precipitationMm != null) {
    const sky = buildSkyClause(input.cloudCoverPct ?? null, input.precipitationMm ?? null);
    if (sky) base = `${base} ${sky}`;
  }

  return base;
}
