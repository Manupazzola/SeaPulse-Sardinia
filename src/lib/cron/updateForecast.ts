import "server-only";
import type { MarineHourlyRecord, WindHourlyRecord, ForecastRequest } from "@/lib/forecast/types";
import { windSeaExposure } from "@/lib/engine/windSea";
import { capRiskColor } from "@/lib/engine/spotLevelCap";
import { computeSurfHour, type SurfSpotConfig, type SurfHourlyInput } from "@/lib/engine/computeSurfRisk";
import { computeKayakHour, type KayakZoneConfig, type KayakHourlyInput } from "@/lib/engine/computeKayakRisk";
import { validKayakInput, validSurfInput, waveRiseTooFast } from "@/lib/engine/inputValidity";
import { buildKayakThresholdSet, buildSurfThresholdSet } from "./thresholdLookup";
import { buildMarineCacheRow, buildWindCacheRow, toUtcTimestamp } from "./rowMapping";
import type {
  ForecastRepository,
  ForecastRiskInsert,
  SpotDerivedInsert,
  GridCellRow,
} from "./repository";
import type { VariableWeight } from "@/types/engine";

export type MarineFetcher = (request: ForecastRequest) => Promise<MarineHourlyRecord[]>;
export type WindFetcher = (request: ForecastRequest) => Promise<WindHourlyRecord[]>;

export type UpdateForecastOptions = {
  forecastDays?: number;
  /** Fonte dei dati: oggi la pipeline a dati aperti (scripts/forecast/run.mts). */
  fetchMarine: MarineFetcher;
  fetchWind: WindFetcher;
};

export type UpdateForecastResult = {
  gridCellsOk: number;
  gridCellsFailed: { gridCellId: number; lat: number; lng: number; error: string }[];
  spotHoursComputed: number;
  zoneHoursComputed: number;
};

/** 8 giorni da mezzanotte, così "adesso + 7 giorni" (lo slider) ha sempre
 *  i dati, a qualunque ora giri l'aggiornamento. */
const DEFAULT_FORECAST_DAYS = 8;

/** "2026-09-16T01:00" → "2026-09-16T00:00" (formato di MarineHourlyRecord.time, UTC). */
function previousHour(time: string): string {
  return new Date(Date.parse(`${time}:00Z`) - 3_600_000).toISOString().slice(0, 16);
}

/**
 * null = un ingresso manca, è fuori dai limiti di plausibilità o l'onda sale di
 * oltre 2 m dall'ora prima (vedi inputValidity.ts).
 */
function surfInputFor(m: MarineHourlyRecord, w: WindHourlyRecord, prev: MarineHourlyRecord | undefined): SurfHourlyInput | null {
  if (waveRiseTooFast(prev, m)) return null;
  return validSurfInput({
    windSpeedKt: w.windSpeed10mKt,
    windDirectionDeg: w.windDirection10mDeg,
    swellWaveHeightM: m.swellWaveHeightM,
    swellWaveDirectionDeg: m.swellWaveDirectionDeg,
    swellWavePeriodS: m.swellWavePeriodS,
    windWaveHeightM: m.windWaveHeightM,
  });
}

function kayakInputFor(m: MarineHourlyRecord, w: WindHourlyRecord, prev: MarineHourlyRecord | undefined): KayakHourlyInput | null {
  if (waveRiseTooFast(prev, m)) return null;
  return validKayakInput({
    windSpeedKt: w.windSpeed10mKt,
    windDirectionDeg: w.windDirection10mDeg,
    waveHeightM: m.waveHeightM,
    waveDirectionDeg: m.waveDirectionDeg,
    oceanCurrentVelocityKmh: m.oceanCurrentVelocityKmh,
  });
}

/**
 * Aggiorna cache grezza + derivati + rischio precalcolato per tutti gli spot e
 * le zone kayak/SUP. Gira 2 volte al giorno dalla pipeline (forecast-pipeline.yml).
 *
 * Isolamento errori per cella: se una cella fallisce, la saltiamo
 * (la cache di quella cella resta quella dell'ultimo run buono — "mai un dato
 * falso spacciato per vero") e continuiamo con le altre, invece di far fallire
 * l'intero aggiornamento per un problema isolato.
 *
 * Buchi punto-per-punto (una variabile null in una singola ora): scrivono
 * comunque una riga, con is_missing=true — mai un'ora silenziosamente assente
 * dalla timeline, mai un colore inventato spacciato per calcolato.
 */
export async function runForecastUpdate(
  repo: ForecastRepository,
  options: UpdateForecastOptions,
): Promise<UpdateForecastResult> {
  const forecastDays = options.forecastDays ?? DEFAULT_FORECAST_DAYS;
  const { fetchMarine, fetchWind } = options;

  const [gridCells, spots, zones, sportLevels, thresholdRows, weightRows] = await Promise.all([
    repo.fetchGridCells(),
    repo.fetchSpots(),
    repo.fetchKayakZones(),
    repo.fetchSportLevels(),
    repo.fetchThresholds(),
    repo.fetchWeights(),
  ]);

  // --- 1. Fetch + cache grezza per cella, isolando i fallimenti ---
  const marineByCell = new Map<number, Map<string, MarineHourlyRecord>>();
  const windByCell = new Map<number, Map<string, WindHourlyRecord>>();
  const gridCellsFailed: UpdateForecastResult["gridCellsFailed"] = [];

  for (const cell of gridCells) {
    try {
      const [marine, wind] = await Promise.all([
        fetchMarine({ latitude: cell.lat, longitude: cell.lng, forecastDays }),
        fetchWind({ latitude: cell.lat, longitude: cell.lng, forecastDays }),
      ]);
      await repo.upsertMarineCache(marine.map((r) => buildMarineCacheRow(cell.id, r)));
      await repo.upsertWindCache(wind.map((r) => buildWindCacheRow(cell.id, r)));
      marineByCell.set(cell.id, new Map(marine.map((r) => [r.time, r])));
      windByCell.set(cell.id, new Map(wind.map((r) => [r.time, r])));
    } catch (err) {
      gridCellsFailed.push({
        gridCellId: cell.id,
        lat: cell.lat,
        lng: cell.lng,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // --- 2. Precompute soglie/pesi una sola volta per livello/sport (non per ora) ---
  const surfLevels = sportLevels.filter((l) => l.sportId === "surf").map((l) => l.code);
  const kayakLevels = sportLevels.filter((l) => l.sportId === "kayak").map((l) => l.code);
  const supLevels = sportLevels.filter((l) => l.sportId === "sup").map((l) => l.code);

  const surfThresholdsByLevel = new Map(surfLevels.map((l) => [l, buildSurfThresholdSet(thresholdRows, l)]));
  const kayakThresholdsByLevel = new Map(kayakLevels.map((l) => [l, buildKayakThresholdSet(thresholdRows, "kayak", l)]));
  const supThresholdsByLevel = new Map(supLevels.map((l) => [l, buildKayakThresholdSet(thresholdRows, "sup", l)]));

  const weightsFor = (sportId: string): VariableWeight[] =>
    weightRows.filter((w) => w.sportId === sportId).map((w) => ({ variableCode: w.variableCode, weight: w.weight }));
  const surfWeights = weightsFor("surf");
  const kayakWeights = weightsFor("kayak");
  const supWeights = weightsFor("sup");

  // --- 3. Spot surf ---
  const derivedRows: SpotDerivedInsert[] = [];
  const riskRows: ForecastRiskInsert[] = [];
  let spotHoursComputed = 0;

  for (const spot of spots) {
    const marineMap = marineByCell.get(spot.waveGridCellId);
    const windMap = windByCell.get(spot.gridCellId);
    if (!marineMap || !windMap) continue; // cella fallita: nessun dato nuovo, cache vecchia resta valida

    const config: SurfSpotConfig = {
      bearingDeg: spot.bearingDeg,
      swellWindowMinDeg: spot.swellWindowMinDeg,
      swellWindowMaxDeg: spot.swellWindowMaxDeg,
      swellWindowWraps: spot.swellWindowWraps,
      bottomType: spot.bottomType,
      hasAsinaraShielding: spot.hasAsinaraShielding,
      swellCoverage: spot.swellCoverage,
      windSeaExposure: windSeaExposure(spot.slug),
    };

    for (const [time, m] of marineMap) {
      const w = windMap.get(time);
      if (!w) continue; // marine e wind dovrebbero avere gli stessi orari; per sicurezza si salta se non combaciano

      const forecastTime = toUtcTimestamp(time);
      spotHoursComputed++;

      const input = surfInputFor(m, w, marineMap.get(previousHour(time)));
      if (!input) {
        derivedRows.push({
          spot_id: spot.id,
          forecast_time: forecastTime,
          is_missing: true,
          swell_effective_height_m: null,
          energy_kj: null,
          sea_condition: null,
        });
        for (const level of surfLevels) {
          riskRows.push({
            spot_id: spot.id,
            sport_id: "surf",
            level_code: level,
            forecast_time: forecastTime,
            color: "rosso",
            score: 0,
            veto_triggered: false,
            veto_reason: "dati_mancanti",
            is_missing: true,
          });
        }
        continue;
      }

      let derivedWritten = false;
      for (const level of surfLevels) {
        const thresholds = surfThresholdsByLevel.get(level);
        if (!thresholds) continue;
        const result = computeSurfHour(config, input, thresholds, surfWeights);

        if (!derivedWritten) {
          derivedRows.push({
            spot_id: spot.id,
            forecast_time: forecastTime,
            is_missing: false,
            swell_effective_height_m: result.derived.swellEffectiveHeightM,
            energy_kj: result.derived.energyKj,
            sea_condition: result.derived.seaCondition,
          });
          derivedWritten = true;
        }

        riskRows.push({
          spot_id: spot.id,
          sport_id: "surf",
          level_code: level,
          forecast_time: forecastTime,
          color: capRiskColor(spot.slug, level, result.risk.color, {
            speedKt: input.windSpeedKt,
            directionDeg: input.windDirectionDeg,
          }),
          score: result.risk.score,
          veto_triggered: result.risk.vetoTriggered,
          veto_reason: result.risk.vetoReason,
          is_missing: false,
        });
      }
    }
  }

  await repo.upsertSpotDerived(derivedRows);
  await repo.upsertForecastRisk(riskRows);

  // --- 4. Zone kayak/SUP ---
  const zoneRiskRows: ForecastRiskInsert[] = [];
  let zoneHoursComputed = 0;

  const kayakSportPlan: { sportId: "kayak" | "sup"; levels: string[]; thresholdsByLevel: Map<string, ReturnType<typeof buildKayakThresholdSet>>; weights: VariableWeight[] }[] = [
    { sportId: "kayak", levels: kayakLevels, thresholdsByLevel: kayakThresholdsByLevel, weights: kayakWeights },
    { sportId: "sup", levels: supLevels, thresholdsByLevel: supThresholdsByLevel, weights: supWeights },
  ];

  for (const zone of zones) {
    const marineMap = marineByCell.get(zone.gridCellId);
    const windMap = windByCell.get(zone.gridCellId);
    if (!marineMap || !windMap) continue;

    const config: KayakZoneConfig = {
      bearingDeg: zone.bearingDeg,
      hasAsinaraShielding: zone.hasAsinaraShielding,
    };

    for (const [time, m] of marineMap) {
      const w = windMap.get(time);
      if (!w) continue;

      const forecastTime = toUtcTimestamp(time);
      zoneHoursComputed++;

      const input = kayakInputFor(m, w, marineMap.get(previousHour(time)));
      if (!input) {
        for (const { sportId, levels } of kayakSportPlan) {
          for (const level of levels) {
            zoneRiskRows.push({
              kayak_zone_id: zone.id,
              sport_id: sportId,
              level_code: level,
              forecast_time: forecastTime,
              color: "rosso",
              score: 0,
              veto_triggered: false,
              veto_reason: "dati_mancanti",
              is_missing: true,
            });
          }
        }
        continue;
      }

      for (const { sportId, levels, thresholdsByLevel, weights } of kayakSportPlan) {
        for (const level of levels) {
          const thresholds = thresholdsByLevel.get(level);
          if (!thresholds) continue;
          const result = computeKayakHour(config, input, thresholds, weights);
          zoneRiskRows.push({
            kayak_zone_id: zone.id,
            sport_id: sportId,
            level_code: level,
            forecast_time: forecastTime,
            color: result.color,
            score: result.score,
            veto_triggered: result.vetoTriggered,
            veto_reason: result.vetoReason,
            is_missing: false,
          });
        }
      }
    }
  }

  await repo.upsertForecastRisk(zoneRiskRows);

  return {
    gridCellsOk: gridCells.length - gridCellsFailed.length,
    gridCellsFailed,
    spotHoursComputed,
    zoneHoursComputed,
  };
}

export type { GridCellRow };
