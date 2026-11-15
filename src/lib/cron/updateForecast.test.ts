import { describe, expect, it, vi } from "vitest";
import { runForecastUpdate } from "./updateForecast";
import type {
  ForecastRepository,
  ForecastRiskInsert,
  KayakZoneConfigRow,
  MarineCacheInsert,
  SpotConfigRow,
  SpotDerivedInsert,
  WindCacheInsert,
} from "./repository";
import type { ThresholdRow } from "./thresholdLookup";
import type { MarineHourlyRecord, WindHourlyRecord } from "@/lib/forecast/types";

const band = (
  sportId: string,
  levelCode: string | null,
  variableCode: string,
  color: ThresholdRow["color"],
  min: number | null,
  max: number | null,
  isVeto = false,
): ThresholdRow => ({
  sportId,
  levelCode,
  variableCode,
  color,
  minValue: min,
  minInclusive: true,
  maxValue: max,
  maxInclusive: false,
  isVeto,
});

const thresholdRows: ThresholdRow[] = [
  band("surf", null, "vento_onshore", "verde", null, null),
  band("surf", null, "vento_crossshore", "verde", null, null),
  band("surf", null, "vento_offshore", "verde", null, null),
  band("surf", "principiante", "onda", "verde", null, null),
  band("surf", "praticante", "onda", "verde", null, null),
  band("surf", null, "qualita_onda", "verde", null, null),
  band("surf", null, "periodo", "verde", null, null),
  band("kayak", "principiante", "vento", "verde", null, null),
  band("kayak", "principiante", "corrente", "verde", null, null),
  band("kayak", "principiante", "onda", "verde", null, null),
  band("sup", "principiante", "vento", "verde", null, null),
  band("sup", "principiante", "corrente", "verde", null, null),
  band("sup", "principiante", "onda", "verde", null, null),
];

const weightRows = [
  { sportId: "surf", variableCode: "vento", weight: 0.35 },
  { sportId: "surf", variableCode: "onda", weight: 0.3 },
  { sportId: "surf", variableCode: "qualita_onda", weight: 0.2 },
  { sportId: "surf", variableCode: "periodo", weight: 0.15 },
  { sportId: "kayak", variableCode: "vento", weight: 0.4 },
  { sportId: "kayak", variableCode: "corrente", weight: 0.35 },
  { sportId: "kayak", variableCode: "onda", weight: 0.25 },
  { sportId: "sup", variableCode: "vento", weight: 0.4 },
  { sportId: "sup", variableCode: "corrente", weight: 0.35 },
  { sportId: "sup", variableCode: "onda", weight: 0.25 },
];

const sportLevels = [
  { sportId: "surf", code: "principiante" },
  { sportId: "surf", code: "praticante" },
  { sportId: "kayak", code: "principiante" },
  { sportId: "sup", code: "principiante" },
];

const spot: SpotConfigRow = {
  id: 100,
  slug: "test-spot",
  gridCellId: 1, // cella A
  waveGridCellId: 1,
  bearingDeg: 20,
  swellWindowMinDeg: 0,
  swellWindowMaxDeg: 45,
  swellWindowWraps: false,
  bottomType: "sabbia",
  hasAsinaraShielding: false,
  swellCoverage: null,
};

const zone: KayakZoneConfigRow = {
  id: 200,
  slug: "test-zone",
  gridCellId: 2, // cella B
  bearingDeg: 0,
  hasAsinaraShielding: false,
};

function makeFakeRepo(): ForecastRepository & {
  marineWrites: MarineCacheInsert[];
  windWrites: WindCacheInsert[];
  derivedWrites: SpotDerivedInsert[];
  riskWrites: ForecastRiskInsert[];
} {
  const marineWrites: MarineCacheInsert[] = [];
  const windWrites: WindCacheInsert[] = [];
  const derivedWrites: SpotDerivedInsert[] = [];
  const riskWrites: ForecastRiskInsert[] = [];

  return {
    marineWrites,
    windWrites,
    derivedWrites,
    riskWrites,
    async fetchGridCells() {
      return [
        { id: 1, lat: 40.8, lng: 8.5 },
        { id: 2, lat: 40.9, lng: 8.7 },
      ];
    },
    async fetchSpots() {
      return [spot];
    },
    async fetchKayakZones() {
      return [zone];
    },
    async fetchSportLevels() {
      return sportLevels;
    },
    async fetchThresholds() {
      return thresholdRows;
    },
    async fetchWeights() {
      return weightRows;
    },
    async upsertMarineCache(rows) {
      marineWrites.push(...rows);
    },
    async upsertWindCache(rows) {
      windWrites.push(...rows);
    },
    async upsertSpotDerived(rows) {
      derivedWrites.push(...rows);
    },
    async upsertForecastRisk(rows) {
      riskWrites.push(...rows);
    },
  };
}

const HOUR_1 = "2026-09-16T00:00";
const HOUR_2 = "2026-09-16T01:00";

describe("runForecastUpdate", () => {
  it("calcola derivati e rischio per spot e zone, propagando is_missing sui buchi orari", async () => {
    const repo = makeFakeRepo();
    const fetchMarine = vi.fn(async ({ latitude }: { latitude: number }) => {
      const complete: MarineHourlyRecord = {
        time: HOUR_1,
        waveHeightM: 0.3,
        waveDirectionDeg: 20,
        swellWaveHeightM: 0.6,
        swellWaveDirectionDeg: 20,
        swellWavePeriodS: 10,
        windWaveHeightM: 0.1,
        windWaveDirectionDeg: 20,
        oceanCurrentVelocityKmh: 0.5,
        oceanCurrentDirectionDeg: 90,
        seaWaterTemperatureC: 20,
      };
      const withGap: MarineHourlyRecord = { ...complete, time: HOUR_2, swellWaveHeightM: null };
      return latitude === 40.8 ? [complete, withGap] : [complete, { ...complete, time: HOUR_2 }];
    });
    const fetchWind = vi.fn(async () => {
      const complete: WindHourlyRecord = {
        time: HOUR_1,
        windSpeed10mKt: 5,
        windDirection10mDeg: 20,
        cloudCoverPct: 10,
        precipitationMm: 0,
        precipitationProbabilityPct: 5,
        airTemperature2mC: 21,
        weatherCode: 0,
      };
      return [complete, { ...complete, time: HOUR_2 }];
    });

    const result = await runForecastUpdate(repo, { forecastDays: 1, fetchMarine, fetchWind });

    expect(result.gridCellsOk).toBe(2);
    expect(result.gridCellsFailed).toEqual([]);

    // Spot surf: 2 ore × 2 livelli = 4 righe di rischio, 2 righe derivate (una per ora).
    const spotRisk = repo.riskWrites.filter((r) => r.spot_id === 100);
    expect(spotRisk).toHaveLength(4);
    expect(repo.derivedWrites).toHaveLength(2);

    const hour2Risk = spotRisk.filter((r) => r.forecast_time === `${HOUR_2}Z`);
    expect(hour2Risk.every((r) => r.is_missing === true)).toBe(true);
    expect(hour2Risk.every((r) => r.color === "rosso" && r.veto_reason === "dati_mancanti")).toBe(true);

    const hour1Risk = spotRisk.filter((r) => r.forecast_time === `${HOUR_1}Z`);
    expect(hour1Risk.every((r) => r.is_missing === false)).toBe(true);

    // Zona kayak/SUP: 2 ore × (1 livello kayak + 1 livello sup) = 4 righe, nessun buco per la cella B.
    const zoneRisk = repo.riskWrites.filter((r) => r.kayak_zone_id === 200);
    expect(zoneRisk).toHaveLength(4);
    expect(zoneRisk.every((r) => r.is_missing === false)).toBe(true);
  });

  it("un valore assurdo del modello (onda 40 m, vento 300 kt) rende l'ora mancante, non rossa", async () => {
    const repo = makeFakeRepo();
    const fetchMarine = vi.fn(async ({ latitude }: { latitude: number }) => {
      const complete: MarineHourlyRecord = {
        time: HOUR_1,
        waveHeightM: 0.3,
        waveDirectionDeg: 20,
        swellWaveHeightM: 0.6,
        swellWaveDirectionDeg: 20,
        swellWavePeriodS: 10,
        windWaveHeightM: 0.1,
        windWaveDirectionDeg: 20,
        oceanCurrentVelocityKmh: 0.5,
        oceanCurrentDirectionDeg: 90,
        seaWaterTemperatureC: 20,
      };
      // cella A (spot surf): swell di 40 m; cella B (zona kayak): onda negativa
      const absurd: MarineHourlyRecord =
        latitude === 40.8
          ? { ...complete, time: HOUR_2, swellWaveHeightM: 40 }
          : { ...complete, time: HOUR_2, waveHeightM: -0.2 };
      return [complete, absurd];
    });
    const fetchWind = vi.fn(async () => {
      const complete: WindHourlyRecord = {
        time: HOUR_1,
        windSpeed10mKt: 5,
        windDirection10mDeg: 20,
        cloudCoverPct: 10,
        precipitationMm: 0,
        precipitationProbabilityPct: 5,
        airTemperature2mC: 21,
        weatherCode: 0,
      };
      return [{ ...complete, windDirection10mDeg: 360 }, { ...complete, time: HOUR_2, windSpeed10mKt: 300 }];
    });

    await runForecastUpdate(repo, { forecastDays: 1, fetchMarine, fetchWind });

    const atHour = (time: string) => repo.riskWrites.filter((r) => r.forecast_time === `${time}Z`);
    expect(atHour(HOUR_2).length).toBeGreaterThan(0);
    expect(atHour(HOUR_2).every((r) => r.is_missing && r.veto_reason === "dati_mancanti")).toBe(true);
    expect(repo.derivedWrites.find((r) => r.forecast_time === `${HOUR_2}Z`)?.is_missing).toBe(true);
    // 360° (arrotondamento di 359,6°) è una direzione valida, non un buco
    expect(atHour(HOUR_1).every((r) => r.is_missing === false)).toBe(true);
  });

  it("onda che sale di oltre 2 m in un'ora: quell'ora è mancante, la successiva (mare rimasto alto) torna valida", async () => {
    const HOUR_3 = "2026-09-16T02:00";
    const repo = makeFakeRepo();
    const fetchMarine = vi.fn(async () => {
      const base: MarineHourlyRecord = {
        time: HOUR_1,
        waveHeightM: 0.6,
        waveDirectionDeg: 20,
        swellWaveHeightM: 0.5,
        swellWaveDirectionDeg: 20,
        swellWavePeriodS: 10,
        windWaveHeightM: 0.1,
        windWaveDirectionDeg: 20,
        oceanCurrentVelocityKmh: 0.5,
        oceanCurrentDirectionDeg: 90,
        seaWaterTemperatureC: 20,
      };
      const high = { ...base, waveHeightM: 3.2, swellWaveHeightM: 3.0 }; // +2,5 m su swell e totale
      return [base, { ...high, time: HOUR_2 }, { ...high, time: HOUR_3 }];
    });
    const fetchWind = vi.fn(async () => {
      const w: WindHourlyRecord = {
        time: HOUR_1,
        windSpeed10mKt: 5,
        windDirection10mDeg: 20,
        cloudCoverPct: 10,
        precipitationMm: 0,
        precipitationProbabilityPct: 5,
        airTemperature2mC: 21,
        weatherCode: 0,
      };
      return [w, { ...w, time: HOUR_2 }, { ...w, time: HOUR_3 }];
    });

    await runForecastUpdate(repo, { forecastDays: 1, fetchMarine, fetchWind });

    const missingAt = (time: string) => repo.riskWrites.filter((r) => r.forecast_time === `${time}Z`).map((r) => r.is_missing);
    expect(missingAt(HOUR_1).every((x) => x === false)).toBe(true);
    expect(missingAt(HOUR_2).length).toBeGreaterThan(0);
    expect(missingAt(HOUR_2).every((x) => x === true)).toBe(true); // spot surf e zona kayak
    expect(missingAt(HOUR_3).every((x) => x === false)).toBe(true);
  });

  it("isola il fallimento di una cella: le altre celle e le entità non collegate restano intatte", async () => {
    const repo = makeFakeRepo();
    const fetchMarine = vi.fn(async ({ latitude }: { latitude: number }) => {
      if (latitude === 40.8) throw new Error("fonte dati giù");
      const complete: MarineHourlyRecord = {
        time: HOUR_1,
        waveHeightM: 0.3,
        waveDirectionDeg: 20,
        swellWaveHeightM: 0.6,
        swellWaveDirectionDeg: 20,
        swellWavePeriodS: 10,
        windWaveHeightM: 0.1,
        windWaveDirectionDeg: 20,
        oceanCurrentVelocityKmh: 0.5,
        oceanCurrentDirectionDeg: 90,
        seaWaterTemperatureC: 20,
      };
      return [complete];
    });
    const fetchWind = vi.fn(async () => [
      {
        time: HOUR_1,
        windSpeed10mKt: 5,
        windDirection10mDeg: 20,
        cloudCoverPct: 10,
        precipitationMm: 0,
        precipitationProbabilityPct: 5,
        airTemperature2mC: 21,
        weatherCode: 0,
      } satisfies WindHourlyRecord,
    ]);

    const result = await runForecastUpdate(repo, { forecastDays: 1, fetchMarine, fetchWind });

    expect(result.gridCellsOk).toBe(1);
    expect(result.gridCellsFailed).toHaveLength(1);
    expect(result.gridCellsFailed[0].gridCellId).toBe(1);
    expect(result.gridCellsFailed[0].error).toMatch(/fonte dati giù/);

    // Lo spot è sulla cella 1 (fallita): nessuna riga scritta per lui.
    expect(repo.riskWrites.some((r) => r.spot_id === 100)).toBe(false);
    expect(repo.derivedWrites).toHaveLength(0);

    // La zona è sulla cella 2 (riuscita): scrive comunque.
    expect(repo.riskWrites.some((r) => r.kayak_zone_id === 200)).toBe(true);
  });
});

describe("mare da un'altra cella (spots.wave_grid_cell_id)", () => {
  it("lo spot prende il mare dalla sua cella del mare e il vento dalla cella vicina", async () => {
    const repo = makeFakeRepo();
    repo.fetchSpots = async () => [{ ...spot, waveGridCellId: 2 }];
    const marine = (swellWaveHeightM: number): MarineHourlyRecord => ({
      time: HOUR_1,
      waveHeightM: swellWaveHeightM,
      waveDirectionDeg: 20,
      swellWaveHeightM,
      swellWaveDirectionDeg: 20,
      swellWavePeriodS: 10,
      windWaveHeightM: 0,
      windWaveDirectionDeg: 20,
      oceanCurrentVelocityKmh: 0.5,
      oceanCurrentDirectionDeg: 90,
      seaWaterTemperatureC: 20,
    });
    // cella A (40.8, vento dello spot): mare 0,4 m; cella B (40.9, mare dello spot): 1,2 m
    const fetchMarine = vi.fn(async ({ latitude }: { latitude: number }) => [marine(latitude === 40.8 ? 0.4 : 1.2)]);
    const fetchWind = vi.fn(async ({ latitude }: { latitude: number }) => [
      {
        time: HOUR_1,
        windSpeed10mKt: latitude === 40.8 ? 5 : 30,
        windDirection10mDeg: 20,
        cloudCoverPct: 10,
        precipitationMm: 0,
        precipitationProbabilityPct: 5,
        airTemperature2mC: 21,
        weatherCode: 0,
      } satisfies WindHourlyRecord,
    ]);

    await runForecastUpdate(repo, { forecastDays: 1, fetchMarine, fetchWind });

    expect(repo.derivedWrites).toHaveLength(1);
    expect(repo.derivedWrites[0].swell_effective_height_m).toBeCloseTo(1.2, 5);
  });
});
