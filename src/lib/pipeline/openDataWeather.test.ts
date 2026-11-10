import { describe, expect, it } from "vitest";
import { OBSERVATION_STATIONS } from "@/lib/verification/stations";
import { GRID_LATS, GRID_LNGS } from "@/lib/home/weatherGrid";
import {
  cellKey,
  gridKey,
  pipelinePoints,
  pipelineTimes,
  weatherGridFromPipeline,
  windRecordsFromPipeline,
  type PipelineWeather,
} from "./openDataWeather";

const N = GRID_LATS.length * GRID_LNGS.length;
const series = (v: number) => ({
  windKt: [v, v + 1],
  windDirDeg: [180, 190],
  cloudPct: [10, 20],
  precipMm: [null, 0.4],
  tempC: [20, 21],
  weatherCode: [0, 95],
});
const result: PipelineWeather = {
  t0: "2026-09-30T23:00",
  hours: 2,
  runs: {},
  points: Object.fromEntries([
    [cellKey(7), series(5)],
    ...Array.from({ length: N }, (_, i) => [gridKey(i), series(i)]),
  ]),
};

describe("pipeline meteo", () => {
  it("punti: prima le celle, poi la griglia nell'ordine di weatherGrid, poi le stazioni", () => {
    const pts = pipelinePoints([{ id: 7, lat: 40.8, lng: 8.5 }]);
    expect(pts[0]).toEqual({ key: "cell:7", lat: 40.8, lng: 8.5 });
    expect(pts[1]).toEqual({ key: "grid:0", lat: GRID_LATS[0], lng: GRID_LNGS[0] });
    expect(pts).toHaveLength(1 + N + OBSERVATION_STATIONS.length);
    expect(pts.at(-1)!.key).toBe(`obs:${OBSERVATION_STATIONS.at(-1)!.code}`);
  });

  it("ore nel formato del cron, anche a cavallo del mese", () => {
    expect(pipelineTimes(result)).toEqual(["2026-09-30T23:00", "2026-10-01T00:00"]);
  });

  it("record del cron come quelli di Open-Meteo, senza probabilità di pioggia", () => {
    const [a, b] = windRecordsFromPipeline(result, cellKey(7));
    expect(a).toMatchObject({ time: "2026-09-30T23:00", windSpeed10mKt: 5, precipitationMm: null });
    expect(b).toMatchObject({ weatherCode: 95, precipitationProbabilityPct: null, airTemperature2mC: 21 });
    // file vecchi senza vento per modello: il campo non c'è
    expect(a.windByModel).toBeUndefined();
  });

  it("vento per modello (indice di accordo); un modello assente dà null", () => {
    const withModels: PipelineWeather = {
      ...result,
      points: {
        [cellKey(7)]: {
          ...series(5),
          windByModel: {
            icon2i: { windKt: [8, 9], windDirDeg: [270, 275] },
            iconeu: { windKt: [10, null], windDirDeg: [280, null] },
          } as NonNullable<PipelineWeather["points"][string]["windByModel"]>,
        },
      },
    };
    const [a, b] = windRecordsFromPipeline(withModels, cellKey(7));
    expect(a.windByModel).toEqual({
      icon2i: { speedKt: 8, dirDeg: 270 },
      iconeu: { speedKt: 10, dirDeg: 280 },
      ecmwf: { speedKt: null, dirDeg: null },
    });
    expect(b.windByModel?.iconeu).toEqual({ speedKt: null, dirDeg: null });
  });

  it("griglia della mappa: i buchi diventano 0, le ore tagliate a YYYY-MM-DDTHH", () => {
    const g = weatherGridFromPipeline(result);
    expect(g.times).toEqual(["2026-09-30T23", "2026-10-01T00"]);
    expect(g.precipMm[0][3]).toBe(0);
    expect(g.windKt[1][3]).toBe(4);
  });
});

describe("griglia larga della mappa", () => {
  const index = (lat: number, lng: number) =>
    GRID_LATS.findIndex((v) => Math.abs(v - lat) < 1e-6) * GRID_LNGS.length +
    GRID_LNGS.findIndex((v) => Math.abs(v - lng) < 1e-6);
  const sardinia = index(39.9, 9.0);
  const barcelona = index(41.4, 2.1);

  it("vento su tutto il reticolo; dove manca resta NaN, mai 0", () => {
    const missing: PipelineWeather = {
      ...result,
      points: { ...result.points, [gridKey(barcelona)]: { ...series(9), windKt: [null, 12], windDirDeg: [null, 200] } },
    };
    const g = weatherGridFromPipeline(missing);
    expect(g.lats).toEqual(GRID_LATS);
    expect(g.windKt[0][barcelona]).toBeNaN();
    expect(g.windDirDeg[0][barcelona]).toBe(0);
    expect(g.windKt[1][barcelona]).toBe(12);
    expect(g.windKt[0][sardinia]).toBe(sardinia);
  });

  it("nuvole e pioggia solo attorno alla Sardegna: fuori si spedisce 0", () => {
    const g = weatherGridFromPipeline(result);
    expect(g.cloudPct[0][sardinia]).toBe(10);
    expect(g.precipMm[1][sardinia]).toBeCloseTo(0.4, 5);
    expect(g.cloudPct[0][barcelona]).toBe(0);
    expect(g.precipMm[1][barcelona]).toBe(0);
  });
});
