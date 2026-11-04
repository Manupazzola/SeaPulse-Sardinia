import { describe, expect, it } from "vitest";
import { compareReviewsBySpot, reviewWaveRange, type ReviewRow } from "./reviews";

function row(over: Partial<ReviewRow>): ReviewRow {
  return {
    id: 1,
    spot_id: 1,
    started_at: "2026-11-04T09:00:00Z",
    review_wave_band: null,
    review_wind_band: null,
    review_sea_quality: null,
    review_feeling: null,
    model_forecast_time: "2026-11-04T09:00:00Z",
    model_color_beginner: null,
    model_color_surfer: null,
    model_risk_missing: null,
    model_wave_m: null,
    model_wave_cmems_m: null,
    model_wave_wam_m: null,
    model_sea_condition: null,
    model_wind_kt: null,
    model_wind_icon2i_kt: null,
    model_wind_iconeu_kt: null,
    model_wind_ecmwf_kt: null,
    ...over,
  };
}

describe("reviewWaveRange", () => {
  it("dà le fasce in metri, piatto fino a 0,25 e 2+ senza tetto", () => {
    expect(reviewWaveRange("piatto")).toEqual({ lo: 0, hi: 0.25 });
    expect(reviewWaveRange("0-0.5")).toEqual({ lo: 0, hi: 0.5 });
    expect(reviewWaveRange("1-1.5")).toEqual({ lo: 1, hi: 1.5 });
    expect(reviewWaveRange("2+")).toEqual({ lo: 2, hi: Infinity });
  });
});

describe("compareReviewsBySpot", () => {
  it("vuoto senza righe", () => {
    expect(compareReviewsBySpot([])).toEqual([]);
  });

  it("conta onda dentro, sopra e sotto la fascia detta", () => {
    const [all] = compareReviewsBySpot([
      row({ review_wave_band: "0.5-1", model_wave_m: 0.8 }),
      row({ review_wave_band: "0.5-1", model_wave_m: 1.3 }),
      row({ review_wave_band: "1-1.5", model_wave_m: 0.6 }),
      row({ review_wave_band: "2+", model_wave_m: 2.4 }),
    ]);
    expect(all.wave.spot).toMatchObject({ n: 4, inside: 2, above: 1, below: 1 });
    expect(all.wave.spot.bias).toBeCloseTo((0.3 - 0.4) / 4);
  });

  it("estremi inclusi, dati mancanti e fasce sconosciute esclusi", () => {
    const [all] = compareReviewsBySpot([
      row({ review_wave_band: "0.5-1", model_wave_m: 1 }),
      row({ review_wave_band: "0.5-1", model_wave_m: null }),
      row({ review_wave_band: null, model_wave_m: 0.7 }),
      row({ review_wave_band: "boh", model_wave_m: 0.7 }),
    ]);
    expect(all.wave.spot).toMatchObject({ n: 1, inside: 1 });
    expect(all.n).toBe(4);
  });

  it("vento per modello e migliore solo con almeno 5 righe", () => {
    const rows = Array.from({ length: 5 }, (_, i) =>
      row({ id: i, review_wind_band: "10-15", model_wind_icon2i_kt: 12, model_wind_ecmwf_kt: 8 }),
    );
    const [all] = compareReviewsBySpot(rows);
    expect(all.wind.icon2i).toMatchObject({ n: 5, inside: 5 });
    expect(all.wind.ecmwf).toMatchObject({ n: 5, below: 5, bias: -2 });
    expect(all.bestWind).toBe("icon2i");
    const [few] = compareReviewsBySpot(rows.slice(0, 4));
    expect(few.bestWind).toBeNull();
  });

  it("incrocia 'per te com'era' col semaforo del modello, 'manca' se assente", () => {
    const [all] = compareReviewsBySpot([
      row({ review_feeling: "troppo", model_color_beginner: "rosso", model_color_surfer: "giallo" }),
      row({ review_feeling: "troppo", model_color_beginner: null, model_color_surfer: "verde" }),
      row({ review_feeling: "facile", model_color_beginner: "verde", model_color_surfer: "verde" }),
      row({ review_feeling: null, model_color_beginner: "verde" }),
    ]);
    expect(all.feeling.beginner.troppo).toEqual({ verde: 0, giallo: 0, rosso: 1, manca: 1 });
    expect(all.feeling.surfer.troppo).toEqual({ verde: 1, giallo: 1, rosso: 0, manca: 0 });
    expect(all.feeling.beginner.facile.verde).toBe(1);
  });

  it("prima tutti gli spot, poi per spot dal più recensito", () => {
    const res = compareReviewsBySpot([row({ spot_id: 2 }), row({ spot_id: 3 }), row({ spot_id: 3 })]);
    expect(res.map((r) => [r.spotId, r.n])).toEqual([
      [null, 3],
      [3, 2],
      [2, 1],
    ]);
  });
});
