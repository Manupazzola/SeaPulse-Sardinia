import { describe, expect, it } from "vitest";
import { OBSERVATION_STATIONS } from "@/lib/verification/stations";
import { SKY_LATS, SKY_LNGS } from "@/lib/home/weatherGrid";
import {
  cellKey,
  gridKey,
  pipelinePoints,
  pipelineTimes,
  weatherGridFromPipeline,
  windRecordsFromPipeline,
  type PipelineWeather,
} from "./openDataWeather";

const N = SKY_LATS.length * SKY_LNGS.length;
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
    expect(pts[1]).toEqual({ key: "grid:0", lat: SKY_LATS[0], lng: SKY_LNGS[0] });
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
