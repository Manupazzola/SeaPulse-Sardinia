import { describe, expect, it } from "vitest";
import { GRID_LATS, GRID_LNGS } from "@/lib/home/weatherGrid";
import { gridKey, cellKey } from "./openDataWeather";
import { marineRecordsFromPipeline, waveGridFromPipeline, type PipelineMarine } from "./openDataMarine";

const N = GRID_LATS.length * GRID_LNGS.length;
const sea = (h: number | null) => ({
  waveHeightM: [h, h],
  waveDirectionDeg: [h === null ? null : 270, h === null ? null : 280],
  swellWaveHeightM: [0.3, 0.4],
  swellWaveDirectionDeg: [300, 310],
  swellWavePeriodS: [8, 9],
  windWaveHeightM: [0.1, 0.2],
  windWaveDirectionDeg: [200, 210],
  currentKmh: [0.5, 0.6],
  currentDirectionDeg: [90, 95],
  seaTemperatureC: [25, 25.1],
});
const result: PipelineMarine = {
  t0: "2026-09-30T23:00",
  hours: 2,
  points: Object.fromEntries([
    [cellKey(3), sea(1.2)],
    // metà griglia "a terra" (vuota), metà in mare
    ...Array.from({ length: N }, (_, i) => [gridKey(i), sea(i % 2 ? null : 1)]),
  ]),
};

describe("pipeline mare", () => {
  it("record del cron come quelli di Open-Meteo Marine", () => {
    const [a, b] = marineRecordsFromPipeline(result, cellKey(3));
    expect(a).toMatchObject({
      time: "2026-09-30T23:00",
      waveHeightM: 1.2,
      swellWavePeriodS: 8,
      seaWaterTemperatureC: 25,
    });
    expect(b).toMatchObject({ time: "2026-10-01T00:00", oceanCurrentVelocityKmh: 0.6, oceanCurrentDirectionDeg: 95 });
  });

  it("ECMWF WAM solo se c'è nel file (indice di accordo)", () => {
    expect(marineRecordsFromPipeline(result, cellKey(3))[0].waveHeightWamM).toBeUndefined();
    const withWam: PipelineMarine = {
      ...result,
      points: { [cellKey(3)]: { ...sea(1.2), waveHeightWamM: [1.5, null] } },
    };
    const [a, b] = marineRecordsFromPipeline(withWam, cellKey(3));
    expect(a.waveHeightWamM).toBe(1.5);
    expect(b.waveHeightWamM).toBeNull();
  });

  it("griglia della mappa: i punti a terra vengono riempiti dai vicini", () => {
    const g = waveGridFromPipeline(result);
    expect(g.times).toEqual(["2026-09-30T23", "2026-10-01T00"]);
    expect([...g.heightM[0]].every((v) => Number.isFinite(v))).toBe(true);
    expect(g.heightM[0][1]).toBeCloseTo(1, 5);
  });
});

describe("griglia larga delle onde", () => {
  const cols = GRID_LNGS.length;
  // mare solo nella prima colonna (a ovest): i punti della mappa hanno solo altezza e direzione
  const onlyWest: PipelineMarine = {
    t0: "2026-09-30T23:00",
    hours: 1,
    points: Object.fromEntries(
      Array.from({ length: N }, (_, i) => [
        gridKey(i),
        { waveHeightM: [i % cols === 0 ? 2 : null], waveDirectionDeg: [i % cols === 0 ? 270 : null] },
      ]),
    ) as unknown as PipelineMarine["points"],
  };

  it("il mare entra nei punti vuoti solo per poche maglie: oltre resta NaN", () => {
    const g = waveGridFromPipeline(onlyWest);
    expect(g.heightM[0][0]).toBe(2);
    expect(g.heightM[0][6]).toBeCloseTo(2, 5); // sei maglie dal mare: riempito
    expect(g.heightM[0][7]).toBeNaN(); // oltre: nessun dato, non un mare lontano
    expect(g.heightM[0][cols - 1]).toBeNaN();
  });
});
