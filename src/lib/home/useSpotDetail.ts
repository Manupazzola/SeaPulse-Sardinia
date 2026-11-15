"use client";

import { useEffect, useRef, useState } from "react";
import { createPublicClient } from "@/lib/supabase/publicClient";
import { hourOffsetToTimestamp } from "./hourOffset";
import { SURF_LEVELS, type ByLevel } from "./surfLevel";
import { classifyWind } from "@/lib/engine/wind";
import { forecastReliability, type ForecastReliability } from "@/lib/engine/reliability";
import { waveAgreement, windAgreement, type WaveAgreement, type WindAgreement } from "@/lib/engine/modelAgreement";
import { displayedWaterTemp, wetsuitRecommendation, type WetsuitRecommendation } from "@/lib/engine/wetsuit";
import { buildSummaryPhrase } from "@/lib/engine/summaryPhrase";
import { RAIN_LOOKAHEAD_HOURS, lightRainNotice, rainAlert, type RainAlert } from "@/lib/engine/heavyRain";
import { THUNDER_LOOKAHEAD_HOURS, thunderAlert, type ThunderAlert } from "@/lib/engine/thunderstorm";
import { evaluateThreshold } from "@/lib/engine/thresholds";
import { capReason } from "@/lib/engine/spotLevelCap";
import { redWindReason } from "./redReason";
import { nothingToSurfReason, type NothingToSurfReason } from "@/lib/engine/computeSurfRisk";
import type { MessageKey } from "@/lib/i18n/t";
import { isFeatureUnlocked } from "./featureGates";
import type { RiskColor, SeaCondition } from "@/lib/supabase/enums";
import type { WindClassification } from "@/types/engine";

export type SpotDetailData = {
  windSpeedKt: number | null;
  windDirectionDeg: number | null;
  windClassification: WindClassification | null;
  waveHeightM: number | null;
  periodS: number | null;
  energyKj: number | null;
  seaCondition: SeaCondition | null;
  waterTempC: number | null;
  reliability: ForecastReliability;
  /** Accordo tra modelli per quest'ora (null = meno di due modelli col dato). Non cambia i semafori. */
  agreement: { wind: WindAgreement | null; wave: WaveAgreement | null };
  wetsuit: WetsuitRecommendation | null;
  /** Giudizio per livello (null = nessun dato di rischio per quel livello). */
  verdicts: ByLevel<LevelVerdict | null>;
  isMissing: boolean;
  summaryPhrase: string | null;
  /** Nuvole/pioggia: funzione freemium (vedi featureGates.ts), oggi gratis per
   *  tutti — il valore c'è sempre qui, sta al chiamante deciderne la resa in UI. */
  cloudCoverPct: number | null;
  precipitationMm: number | null;
  precipitationProbabilityPct: number | null;
  /** Avviso temporale per l'ora scelta e le 6 successive (null = nessuno). Non cambia i semafori. */
  thunder: ThunderAlert | null;
  /** Pioggia forte/intensa nelle prossime ore: avviso aperto a tutti, anche se nuvole/pioggia sono dietro login. */
  rain: RainAlert | null;
  /** Qualsiasi pioggia nelle prossime ore (consiglio): solo registrati, come le metriche pioggia. */
  lightRain: RainAlert | null;
};

/**
 * `capReason`: chiave del perché il colore è stato abbassato da un tetto per spot (spotLevelCap.ts), null = nessuno.
 * `nothingToSurf`: rosso perché non c'è niente da surfare (mare piatto, periodo corto), non un pericolo.
 */
export type LevelVerdict = {
  color: RiskColor;
  vetoTriggered: boolean;
  capReason: MessageKey | null;
  nothingToSurf: NothingToSurfReason | null;
  /** Rosso con vento rosso: etichetta del vento (redReason.ts), null = nessuna. */
  windReason: MessageKey | null;
};

export type SpotDetailState = {
  loading: boolean;
  error: string | null;
  data: SpotDetailData | null;
};

/**
 * Tutto quello che serve alla scheda spot per un'ora, col giudizio di ogni livello.
 * `spotId` null disattiva il fetch (sheet chiuso) — evita query inutili.
 */
export function useSpotDetail(
  spotId: number | null,
  hourOffset: number,
  loggedIn: boolean,
): SpotDetailState {
  const [state, setState] = useState<SpotDetailState>({ loading: true, error: null, data: null });
  // Spot dei dati attuali: cambiando solo l'ora si tengono quelli vecchi a
  // schermo finché arrivano i nuovi (niente "Carico…" a ogni tocco di − / +).
  const dataSpot = useRef<number | null>(null);

  useEffect(() => {
    // spotId null (sheet chiusa): niente da fare, il valore restituito sotto
    // è derivato dalla prop, non serve un setState per "resettare" lo stato.
    if (spotId === null) return;

    let cancelled = false;
    const supabase = createPublicClient();
    const forecastTime = hourOffsetToTimestamp(hourOffset);

    (async () => {
      const sameSpot = dataSpot.current === spotId;
      setState((prev) => ({ loading: true, error: null, data: sameSpot ? prev.data : null }));
      dataSpot.current = spotId;
      const spotRes = await supabase
        .from("spots")
        .select("bearing_deg, grid_cell_id, wave_grid_cell_id, slug")
        .eq("id", spotId)
        .single();
      if (cancelled) return;
      if (spotRes.error || spotRes.data.grid_cell_id === null) {
        setState({ loading: false, error: spotRes.error?.message ?? "Spot senza cella dati", data: null });
        return;
      }
      const { bearing_deg: bearingDeg, grid_cell_id: gridCellId } = spotRes.data;
      // il mare può venire da un'altra cella (punto dati dell'autore, 0028); il vento mai
      const waveCellId = spotRes.data.wave_grid_cell_id ?? gridCellId;

      const [windRes, marineRes, derivedRes, riskRes, thresholdsRes, codesRes] = await Promise.all([
        supabase
          .from("forecast_cache_wind")
          .select(
            "wind_speed_10m_kt, wind_direction_10m_deg, cloud_cover_pct, precipitation_mm, precipitation_probability_pct, is_missing, wind_kt_icon2i, wind_kt_iconeu, wind_kt_ecmwf, wind_dir_icon2i_deg, wind_dir_iconeu_deg, wind_dir_ecmwf_deg",
          )
          .eq("grid_cell_id", gridCellId)
          .eq("forecast_time", forecastTime)
          .maybeSingle(),
        supabase
          .from("forecast_cache_marine")
          .select("sea_water_temperature_c, swell_wave_period_s, is_missing, wave_height_cmems_m, wave_height_wam_m")
          .eq("grid_cell_id", waveCellId)
          .eq("forecast_time", forecastTime)
          .maybeSingle(),
        supabase
          .from("spot_forecast_derived")
          .select("swell_effective_height_m, energy_kj, sea_condition, is_missing")
          .eq("spot_id", spotId)
          .eq("forecast_time", forecastTime)
          .maybeSingle(),
        supabase
          .from("forecast_risk")
          .select("level_code, color, veto_triggered, veto_reason, is_missing")
          .eq("spot_id", spotId)
          .eq("sport_id", "surf")
          .in("level_code", [...SURF_LEVELS])
          .eq("forecast_time", forecastTime),
        supabase
          .from("thresholds")
          .select("sport_id, level_code, variable_code, color, min_value, min_inclusive, max_value, max_inclusive, is_veto")
          .eq("sport_id", "surf")
          .is("level_code", null)
          .in("variable_code", ["vento_onshore", "vento_crossshore", "vento_offshore"]),
        supabase
          .from("forecast_cache_wind")
          .select("forecast_time, weather_code, precipitation_mm")
          .eq("grid_cell_id", gridCellId)
          .gte("forecast_time", forecastTime)
          .lte("forecast_time", hourOffsetToTimestamp(hourOffset + Math.max(THUNDER_LOOKAHEAD_HOURS, RAIN_LOOKAHEAD_HOURS))),
      ]);
      if (cancelled) return;

      const firstError =
        windRes.error?.message ??
        marineRes.error?.message ??
        derivedRes.error?.message ??
        riskRes.error?.message ??
        thresholdsRes.error?.message ??
        null;
      if (firstError) {
        setState({ loading: false, error: firstError, data: null });
        return;
      }

      const windSpeedKt = windRes.data?.wind_speed_10m_kt ?? null;
      const windDirectionDeg = windRes.data?.wind_direction_10m_deg ?? null;
      const windClassification =
        windDirectionDeg !== null ? classifyWind(windDirectionDeg, bearingDeg).classification : null;
      const cloudCoverPct = windRes.data?.cloud_cover_pct ?? null;
      const precipitationMm = windRes.data?.precipitation_mm ?? null;
      const precipitationProbabilityPct = windRes.data?.precipitation_probability_pct ?? null;

      const waveHeightM = derivedRes.data?.swell_effective_height_m ?? null;
      const periodS = marineRes.data?.swell_wave_period_s ?? null;
      const energyKj = derivedRes.data?.energy_kj ?? null;
      const seaCondition = (derivedRes.data?.sea_condition as SeaCondition | null) ?? null;
      // Gradi interi come li mostra la scheda; fuori 5–35 °C ⇒ null ("—"), e la muta segue lo stesso valore.
      const rawWaterTempC = marineRes.data?.sea_water_temperature_c ?? null;
      const waterTempC = displayedWaterTemp(rawWaterTempC);
      // Codici meteo dall'ora scelta alle 6 dopo, allineati per offset (un buco = null).
      // L'errore di questa query non blocca la scheda: l'avviso è un extra.
      const codeByTime = new Map(
        (codesRes.data ?? []).map((r) => [new Date(r.forecast_time).getTime(), r.weather_code]),
      );
      const codesByOffset = Array.from(
        { length: THUNDER_LOOKAHEAD_HOURS + 1 },
        (_, i) => codeByTime.get(new Date(hourOffsetToTimestamp(hourOffset + i)).getTime()) ?? null,
      );

      const mmByTime = new Map(
        (codesRes.data ?? []).map((r) => [new Date(r.forecast_time).getTime(), r.precipitation_mm]),
      );
      const rainByOffset = Array.from(
        { length: RAIN_LOOKAHEAD_HOURS + 1 },
        (_, i) => mmByTime.get(new Date(hourOffsetToTimestamp(hourOffset + i)).getTime()) ?? null,
      );

      // Colore del vento dalle soglie del DB: serve alla frase e all'etichetta del rosso.
      const windColor =
        windSpeedKt !== null && windClassification !== null
          ? computeWindColor(thresholdsRes.data ?? [], windClassification, windSpeedKt)
          : null;

      const riskRows = riskRes.data ?? [];
      const verdicts = Object.fromEntries(
        SURF_LEVELS.map((level) => {
          const row = riskRows.find((r) => r.level_code === level);
          if (!row || row.is_missing || !row.color) return [level, null];
          const color = row.color as RiskColor;
          const nothingToSurf = color === "rosso" ? nothingToSurfReason(row.veto_reason) : null;
          // stesso vento della riga di rischio (cron): il tetto si riconosce da qui
          const cap =
            windSpeedKt !== null && windDirectionDeg !== null && color === "rosso"
              ? capReason(spotRes.data.slug, level, { speedKt: windSpeedKt, directionDeg: windDirectionDeg })
              : null;
          return [
            level,
            {
              color,
              vetoTriggered: row.veto_triggered ?? false,
              nothingToSurf,
              capReason: cap,
              windReason: redWindReason({ color, nothingToSurf, capReason: cap, windColor, windClassification }),
            },
          ];
        }),
      ) as ByLevel<LevelVerdict | null>;

      const isMissing =
        (windRes.data?.is_missing ?? true) ||
        (marineRes.data?.is_missing ?? true) ||
        (derivedRes.data?.is_missing ?? true) ||
        SURF_LEVELS.every((level) => verdicts[level] === null);

      let summaryPhrase: string | null = null;
      if (
        !isMissing &&
        seaCondition !== null &&
        waveHeightM !== null &&
        windSpeedKt !== null &&
        windClassification !== null &&
        windColor !== null
      ) {
        const skyUnlocked = isFeatureUnlocked("cloudsRain", loggedIn);
        summaryPhrase = buildSummaryPhrase({
          seaCondition,
          waveHeightM,
          windSpeedKt,
          windClassification,
          windColor,
          // Omessi del tutto (non passati) quando il gate non è sbloccato —
          // buildSummaryPhrase non aggiunge nessuna frase in quel caso.
          ...(skyUnlocked ? { cloudCoverPct, precipitationMm } : {}),
        });
      }

      setState({
        loading: false,
        error: null,
        data: {
          windSpeedKt,
          windDirectionDeg,
          windClassification,
          waveHeightM,
          periodS,
          energyKj,
          seaCondition,
          waterTempC,
          reliability: forecastReliability(hourOffset),
          agreement: {
            wind: windAgreement([
              { speedKt: windRes.data?.wind_kt_icon2i ?? null, dirDeg: windRes.data?.wind_dir_icon2i_deg ?? null },
              { speedKt: windRes.data?.wind_kt_iconeu ?? null, dirDeg: windRes.data?.wind_dir_iconeu_deg ?? null },
              { speedKt: windRes.data?.wind_kt_ecmwf ?? null, dirDeg: windRes.data?.wind_dir_ecmwf_deg ?? null },
            ]),
            wave: waveAgreement(marineRes.data?.wave_height_cmems_m ?? null, marineRes.data?.wave_height_wam_m ?? null),
          },
          wetsuit: wetsuitRecommendation(rawWaterTempC),
          verdicts,
          isMissing,
          summaryPhrase,
          cloudCoverPct,
          precipitationMm,
          precipitationProbabilityPct,
          thunder: thunderAlert(codesByOffset),
          rain: rainAlert(rainByOffset),
          lightRain: isFeatureUnlocked("cloudsRain", loggedIn) ? lightRainNotice(rainByOffset) : null,
        },
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [spotId, hourOffset, loggedIn]);

  return spotId === null ? { loading: false, error: null, data: null } : state;
}

type RawThresholdRow = {
  variable_code: string;
  color: RiskColor;
  min_value: number | null;
  min_inclusive: boolean;
  max_value: number | null;
  max_inclusive: boolean;
  is_veto: boolean;
};

function computeWindColor(
  thresholdRows: RawThresholdRow[],
  classification: WindClassification,
  windSpeedKt: number,
): RiskColor {
  const variableCode =
    classification === "onshore"
      ? "vento_onshore"
      : classification === "cross-shore"
        ? "vento_crossshore"
        : "vento_offshore";
  const bands = thresholdRows
    .filter((r) => r.variable_code === variableCode)
    .map((r) => ({
      color: r.color,
      minValue: r.min_value,
      minInclusive: r.min_inclusive,
      maxValue: r.max_value,
      maxInclusive: r.max_inclusive,
      isVeto: r.is_veto,
    }));
  return evaluateThreshold(windSpeedKt, bands).color;
}
