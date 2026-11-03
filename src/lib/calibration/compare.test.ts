import { describe, expect, it } from "vitest";
import {
  MIN_SAMPLES,
  bestOffshore,
  bestWind,
  compareBySpot,
  windBandRange,
  windOffset,
  type CompareRow,
  type WaveStats,
  type WindStats,
} from "./compare";

function row(over: Partial<CompareRow> = {}): CompareRow {
  return {
    spot_id: 1,
    wave_m: 1,
    wave_over_max: false,
    period_s: null,
    wind_band: "10-15",
    my_color_beginner: "giallo",
    my_color_surfer: "verde",
    model_color_beginner: "giallo",
    model_color_surfer: "verde",
    model_wave_m: null,
    model_wave_cmems_m: null,
    model_wave_wam_m: null,
    model_period_s: null,
    model_wind_kt: null,
    model_wind_icon2i_kt: null,
    model_wind_iconeu_kt: null,
    model_wind_ecmwf_kt: null,
    ...over,
  };
}

describe("fasce di vento", () => {
  it("legge i limiti, 25+ senza tetto", () => {
    expect(windBandRange("5-10")).toEqual({ lo: 5, hi: 10 });
    expect(windBandRange("25+")).toEqual({ lo: 25, hi: Infinity });
  });
  it("distanza dalla fascia: 0 dentro (estremi inclusi), + sopra, − sotto", () => {
    expect(windOffset(10, "10-15")).toBe(0);
    expect(windOffset(15, "10-15")).toBe(0);
    expect(windOffset(18, "10-15")).toBe(3);
    expect(windOffset(7, "10-15")).toBe(-3);
    expect(windOffset(40, "25+")).toBe(0);
  });
});

describe("compareBySpot", () => {
  it("nessuna riga ⇒ nessun riepilogo", () => {
    expect(compareBySpot([])).toEqual([]);
  });

  it("prima il totale, poi gli spot dal più registrato", () => {
    const out = compareBySpot([row({ spot_id: 2 }), row({ spot_id: 1 }), row({ spot_id: 2 })]);
    expect(out.map((s) => [s.spotId, s.n])).toEqual([
      [null, 3],
      [2, 2],
      [1, 1],
    ]);
  });

  it("onda allo spot: scarto medio e errore assoluto; il 3+ è escluso", () => {
    const [all] = compareBySpot([
      row({ wave_m: 1, model_wave_m: 1.5 }), // +0,5
      row({ wave_m: 1, model_wave_m: 0.75 }), // −0,25
      row({ wave_m: 3, wave_over_max: true, model_wave_m: 1 }), // esclusa
      row({ wave_m: 1, model_wave_m: null }), // modello senza dato: esclusa
    ]);
    expect(all.waveOverMax).toBe(1);
    expect(all.wave.spot.n).toBe(2);
    expect(all.wave.spot.bias).toBeCloseTo(0.125);
    expect(all.wave.spot.mae).toBeCloseTo(0.375);
  });

  it("al largo: rapporto visto/modello e sua dispersione; sotto 0,1 m niente rapporto", () => {
    const [all] = compareBySpot([
      row({ wave_m: 0.5, model_wave_cmems_m: 1 }), // 0,5
      row({ wave_m: 1, model_wave_cmems_m: 2 }), // 0,5
      row({ wave_m: 0.25, model_wave_cmems_m: 0.05 }), // modello troppo basso: niente rapporto
    ]);
    expect(all.wave.cmems.n).toBe(3);
    expect(all.wave.cmems.nRatio).toBe(2);
    expect(all.wave.cmems.ratioMean).toBeCloseTo(0.5);
    expect(all.wave.cmems.ratioCv).toBeCloseTo(0);
  });

  it("vento per modello: dentro/sopra/sotto e scarto medio", () => {
    const [all] = compareBySpot([
      row({ wind_band: "10-15", model_wind_icon2i_kt: 12, model_wind_ecmwf_kt: 8 }),
      row({ wind_band: "10-15", model_wind_icon2i_kt: 17, model_wind_ecmwf_kt: 9 }),
    ]);
    expect(all.wind.icon2i).toEqual({ n: 2, inside: 1, above: 1, below: 0, bias: 1 });
    expect(all.wind.ecmwf).toEqual({ n: 2, inside: 0, above: 0, below: 2, bias: -1.5 });
    expect(all.wind.iconeu.n).toBe(0);
    expect(all.wind.iconeu.bias).toBeNull();
  });

  it("periodo: solo righe col cronometro e col periodo del modello", () => {
    const [all] = compareBySpot([
      row({ period_s: 8, model_period_s: 9 }),
      row({ period_s: 10, model_period_s: 7 }),
      row({ period_s: null, model_period_s: 9 }),
    ]);
    expect(all.period).toEqual({ n: 2, bias: -1, mae: 2 });
  });

  it("semafori per livello", () => {
    const [all] = compareBySpot([
      row({ my_color_beginner: "verde", model_color_beginner: "rosso" }),
      row({ my_color_beginner: "rosso", model_color_beginner: "giallo" }),
      row({ my_color_beginner: "giallo", model_color_beginner: null }),
      row(),
    ]);
    expect(all.colors.beginner).toEqual({
      uguale: 1,
      modello_piu_prudente: 1,
      modello_meno_prudente: 1,
      manca_modello: 1,
    });
    expect(all.colors.surfer.uguale).toBe(4);
  });
});

function ws(nRatio: number, ratioCv: number | null): WaveStats {
  return { n: nRatio, bias: null, mae: null, nRatio, ratioMean: 1, ratioCv };
}
function wind(n: number, inside: number, bias: number | null): WindStats {
  return { n, inside, above: n - inside, below: 0, bias };
}

describe("migliore", () => {
  it("al largo: nessuno con pochi dati, poi la dispersione più bassa", () => {
    const few = MIN_SAMPLES - 1;
    expect(bestOffshore({ spot: ws(0, null), cmems: ws(few, 0.1), wam: ws(few, 0.3) })).toBeNull();
    expect(bestOffshore({ spot: ws(0, null), cmems: ws(MIN_SAMPLES, 0.3), wam: ws(MIN_SAMPLES, 0.1) })).toBe("wam");
    expect(bestOffshore({ spot: ws(0, null), cmems: ws(MIN_SAMPLES, 0.3), wam: ws(few, 0.1) })).toBe("cmems");
    expect(bestOffshore({ spot: ws(0, null), cmems: ws(MIN_SAMPLES, 0.2), wam: ws(MIN_SAMPLES, 0.2) })).toBeNull();
  });

  it("vento: più volte dentro la fascia; a parità chi sbaglia meno; il combinato non concorre", () => {
    const n = MIN_SAMPLES;
    expect(
      bestWind({ combinato: wind(n, n, 0), icon2i: wind(n, 3, 1), iconeu: wind(n, 4, 2), ecmwf: wind(n, 2, 1) }),
    ).toBe("iconeu");
    expect(
      bestWind({ combinato: wind(n, n, 0), icon2i: wind(n, 4, 0.5), iconeu: wind(n, 4, -2), ecmwf: wind(0, 0, null) }),
    ).toBe("icon2i");
    expect(
      bestWind({ combinato: wind(n, n, 0), icon2i: wind(n, 4, 1), iconeu: wind(n, 4, -1), ecmwf: wind(0, 0, null) }),
    ).toBeNull();
    expect(
      bestWind({ combinato: wind(n, n, 0), icon2i: wind(1, 1, 0), iconeu: wind(1, 1, 0), ecmwf: wind(1, 1, 0) }),
    ).toBeNull();
  });
});
