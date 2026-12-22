import { classifyWind } from "./wind";
import { effectiveSwellHeight } from "./shielding";
import { swellCoverageFactor } from "./swellCoverage";
import { perceivedWaveHeight } from "./bottomMultiplier";
import { waveEnergyKj } from "./energy";
import { seaCondition } from "./seaCondition";
import { windWaveToSwellRatio } from "./waveQuality";
import { isWithinSwellWindow } from "./exposureWindow";
import { evaluateThreshold, evaluateThresholdWithTolerance } from "./thresholds";
import { aggregateRisk } from "./score";
import { combineWaveHeights, windSeaAtSpot } from "./windSea";
import type { RiskAggregation, ThresholdBand, VariableColor, VariableWeight } from "@/types/engine";
import type { SeaCondition } from "@/lib/supabase/enums";

/**
 * Motivo del rosso "non c'è niente da surfare" (senza veto), scritto in
 * `forecast_risk.veto_reason`: uguale per Beginner e Surfer, non è un pericolo.
 */
export const NOTHING_TO_SURF = { mare_piatto: "mare_piatto", periodo_corto: "periodo_corto" } as const;
export type NothingToSurfReason = (typeof NOTHING_TO_SURF)[keyof typeof NOTHING_TO_SURF];

export function nothingToSurfReason(vetoReason: string | null | undefined): NothingToSurfReason | null {
  return vetoReason === NOTHING_TO_SURF.mare_piatto || vetoReason === NOTHING_TO_SURF.periodo_corto
    ? vetoReason
    : null;
}

export type SurfSpotConfig = {
  bearingDeg: number;
  swellWindowMinDeg: number;
  swellWindowMaxDeg: number;
  swellWindowWraps: boolean;
  bottomType: string;
  hasAsinaraShielding: boolean;
  /** Copertura per direzione (72 fattori, vedi swellCoverage.ts). Se c'è, sostituisce la tabella dell'Asinara. */
  swellCoverage?: readonly number[] | null;
  /** Quota di mare di vento che arriva a riva (0/assente = solo swell). Vedi windSea.ts. */
  windSeaExposure?: number;
};

export type SurfHourlyInput = {
  windSpeedKt: number;
  windDirectionDeg: number;
  swellWaveHeightM: number;
  swellWaveDirectionDeg: number;
  swellWavePeriodS: number;
  windWaveHeightM: number;
};

/** Bande soglia già filtrate per sport='surf' e il livello richiesto (onda) o senza livello (le altre). */
export type SurfThresholdSet = {
  ventoOnshore: ThresholdBand[];
  ventoCrossshore: ThresholdBand[];
  ventoOffshore: ThresholdBand[];
  onda: ThresholdBand[];
  qualitaOnda: ThresholdBand[];
  periodo: ThresholdBand[];
};

export type SurfDerived = {
  swellEffectiveHeightM: number;
  energyKj: number;
  seaCondition: SeaCondition;
};

export type SurfComputation = {
  derived: SurfDerived;
  risk: RiskAggregation;
};

const WIND_BANDS_BY_CLASSIFICATION = {
  onshore: "ventoOnshore",
  "cross-shore": "ventoCrossshore",
  offshore: "ventoOffshore",
} as const;

/**
 * Calcola rischio + derivati per uno spot surf in una singola ora.
 *
 * Note sulla pipeline (dove il brief lascia margine di interpretazione):
 * - Se lo swell arriva da fuori la finestra di esposizione dello spot, "non
 *   conta" (brief): trattato come altezza 0 prima di schermatura/energia, non
 *   come se lo spot vedesse comunque quell'onda.
 * - Rapporto qualità onda su swell EFFETTIVO (post-schermatura), per coerenza
 *   con l'energia — entrambi guardano "quanto swell arriva davvero allo spot".
 * - Se lo swell effettivo è 0 (rapporto indefinito) la qualità onda va a rosso:
 *   non possiamo chiamare "pulita" un'onda che non esiste; caso limite a basso
 *   impatto pratico, dato che in quello scenario "onda" è già rosso piatto.
 *
 * `toleranceFraction` (default 0 = nessuna tolleranza, comportamento normale)
 * fa contare come verdi i gialli vicini al verde (il rosso resta rosso) — usato SOLO dalla scansione "finestra migliore del
 * giorno" (src/lib/engine/bestWindow.ts) per non far spezzare una finestra di
 * bel tempo da un valore di poco oltre soglia. Mai per il colore mostrato
 * all'utente per una singola ora.
 */
export function computeSurfHour(
  config: SurfSpotConfig,
  input: SurfHourlyInput,
  thresholds: SurfThresholdSet,
  weights: VariableWeight[],
  toleranceFraction = 0,
): SurfComputation {
  // Un'ora rossa per l'utente resta rossa anche per le finestre: senza questo,
  // gialli promossi a verde potevano abbassare un rosso da punteggio.
  if (toleranceFraction > 0) {
    const strict = computeSurfHour(config, input, thresholds, weights);
    if (strict.risk.color === "rosso") return strict;
  }

  const withinWindow = isWithinSwellWindow(
    input.swellWaveDirectionDeg,
    config.swellWindowMinDeg,
    config.swellWindowMaxDeg,
    config.swellWindowWraps,
  );
  const swellForSpot = withinWindow ? input.swellWaveHeightM : 0;

  const swellEffectiveHeightM = config.swellCoverage
    ? swellForSpot * swellCoverageFactor(config.swellCoverage, input.swellWaveDirectionDeg)
    : effectiveSwellHeight(swellForSpot, input.swellWaveDirectionDeg, config.hasAsinaraShielding);
  // Mare di vento (solo spot con esposizione tarata): somma in energia allo swell.
  // L'altezza mostrata, la soglia onda e il piatto usano il totale; energia e
  // rapporto di qualità restano sul solo swell.
  const windSeaM = windSeaAtSpot(
    input.windWaveHeightM,
    input.windDirectionDeg,
    config.bearingDeg,
    config.windSeaExposure ?? 0,
  );
  const waveHeightM = combineWaveHeights(swellEffectiveHeightM, windSeaM);
  const perceivedHeightM = perceivedWaveHeight(waveHeightM, config.bottomType);
  const energyKj = waveEnergyKj(swellEffectiveHeightM, input.swellWavePeriodS);
  const sea = seaCondition(input.windSpeedKt, input.swellWavePeriodS);

  const { classification } = classifyWind(input.windDirectionDeg, config.bearingDeg);
  const windBands = thresholds[WIND_BANDS_BY_CLASSIFICATION[classification]];
  const ventoEval = evaluateThresholdWithTolerance(input.windSpeedKt, windBands, toleranceFraction);
  const ondaEval = evaluateThresholdWithTolerance(perceivedHeightM, thresholds.onda, toleranceFraction);

  const ratio = windWaveToSwellRatio(input.windWaveHeightM, swellEffectiveHeightM);
  const qualitaEval =
    ratio === null
      ? { color: "rosso" as const, isVeto: false }
      : evaluateThresholdWithTolerance(ratio, thresholds.qualitaOnda, toleranceFraction);

  const periodoEval = evaluateThresholdWithTolerance(input.swellWavePeriodS, thresholds.periodo, toleranceFraction);

  const variableColors: VariableColor[] = [
    { variableCode: "vento", color: ventoEval.color, isVeto: ventoEval.isVeto },
    { variableCode: "onda", color: ondaEval.color, isVeto: ondaEval.isVeto },
    { variableCode: "qualita_onda", color: qualitaEval.color, isVeto: qualitaEval.isVeto },
    { variableCode: "periodo", color: periodoEval.color, isVeto: periodoEval.isVeto },
  ];

  const risk = aggregateRisk(variableColors, weights);

  // "Non surfabile" (scelto con l'utente, 2026-09-26): mare piatto (coda
  // bassa dell'onda, rossa ma senza veto) o periodo rosso (< 5s nel brief)
  // danno sempre rosso. Nella sola media pesata un 3s con onda e vento buoni
  // usciva verde, e un mare piatto con poco vento giallo. Nessun veto: non è
  // "onda pericolosa", semplicemente non c'è niente da surfare.
  // Il motivo va in `vetoReason` (senza veto): la scheda distingue questo rosso
  // da quello pericoloso (decisione dell'autore, 31/10/2026).
  const flatSea = ondaEval.color === "rosso" && !ondaEval.isVeto;
  const unsurfablePeriod = periodoEval.color === "rosso";
  if (!risk.vetoTriggered && (flatSea || unsurfablePeriod)) {
    risk.color = "rosso";
    risk.vetoReason = flatSea ? NOTHING_TO_SURF.mare_piatto : NOTHING_TO_SURF.periodo_corto;
  }

  // Il verde richiede swell vero (decisione dell'autore, 22/12/2026): se il solo swell
  // allo spot è sotto la soglia minima surfabile del livello (coda bassa dell'onda,
  // rossa senza veto), il mare di vento può portare al massimo al giallo. È onda corta
  // e disordinata: non è una giornata "vai tranquillo". Soglia sempre senza tolleranza,
  // così neanche le finestre migliori lo promuovono a verde.
  if (risk.color === "verde" && windSeaM > 0) {
    const swellOnly = evaluateThreshold(perceivedWaveHeight(swellEffectiveHeightM, config.bottomType), thresholds.onda);
    if (swellOnly.color === "rosso" && !swellOnly.isVeto) risk.color = "giallo";
  }

  return {
    derived: { swellEffectiveHeightM: waveHeightM, energyKj, seaCondition: sea },
    risk,
  };
}
