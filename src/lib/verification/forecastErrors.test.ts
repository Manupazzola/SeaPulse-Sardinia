import { describe, expect, it } from "vitest";
import type { PipelineMarine } from "@/lib/pipeline/openDataMarine";
import type { PipelineWeather } from "@/lib/pipeline/openDataWeather";
import {
  directionError,
  forecastErrors,
  forecastFileName,
  hourlyObservations,
  issuedAtFromFileName,
  MAX_LEAD_H,
  stationForecast,
} from "./forecastErrors";

const HOURS = 100;
const ramp = (start: number) => Array.from({ length: HOURS }, (_, i) => start + i);

function weather(): PipelineWeather {
  const series = (kt: number[], dir: number) => ({ windKt: kt, windDirDeg: kt.map(() => dir) });
  return {
    t0: "2026-11-05T00:00",
    hours: HOURS,
    runs: { icon2i: "2026110500", iconeu: "2026110500", ecmwf: "2026110500" },
    points: {
      "obs:LIEA": {
        ...series(ramp(0), 350),
        cloudPct: [],
        precipMm: [],
        tempC: [],
        weatherCode: [],
        windByModel: {
          // un modello che finisce prima degli altri
          icon2i: { windKt: ramp(1).map((v, i) => (i < 48 ? v : null)), windDirDeg: ramp(0).map(() => 10) },
          iconeu: series(ramp(2), 0),
          ecmwf: series(ramp(-1), 180),
        },
      },
    },
  };
}

function marine(): PipelineMarine {
  return {
    t0: "2026-11-05T00:00",
    hours: HOURS,
    wam: { run: "2026110500", error: null },
    points: {
      "obs:6100023": {
        waveHeightM: ramp(0).map(() => 1.2),
        waveHeightWamM: ramp(0).map(() => 1.5),
      } as PipelineMarine["points"][string],
    },
  };
}

const issued = new Date("2026-11-05T08:20:00Z");

describe("stationForecast", () => {
  it("tiene solo le ore dopo il giro, fino a 72 h, con ogni modello", () => {
    const f = stationForecast(weather(), marine(), issued);
    expect(f.times[0]).toBe("2026-11-05T09:00:00.000Z");
    expect(f.times).toHaveLength(MAX_LEAD_H);
    expect(f.times.at(-1)).toBe("2026-11-08T08:00:00.000Z");
    expect(f.stations.LIEA.windKt!.combined[0]).toBe(9);
    expect(f.stations.LIEA.windKt!.icon2i[0]).toBe(10);
    expect(f.stations.LIEA.windKt!.icon2i[60]).toBeNull();
    expect(f.stations["6100023"].waveM!.wam[0]).toBe(1.5);
    expect(f.wamRun).toBe("2026110500");
  });

  it("stazione assente dalla pipeline: nessuna previsione, mai valori inventati", () => {
    const f = stationForecast(weather(), marine(), issued);
    expect(f.stations.LIEO).toBeUndefined();
  });
});

describe("hourlyObservations", () => {
  it("prende il METAR più vicino all'ora entro 15 minuti", () => {
    const obs = hourlyObservations({
      wind: [
        { station: "LIEE", time: "2026-11-05T08:50:00Z", windKt: 6, windDirDeg: 20 },
        { station: "LIEE", time: "2026-11-05T09:20:00Z", windKt: 9, windDirDeg: 30 },
        { station: "LIEE", time: "2026-11-05T09:55:00Z", windKt: 7, windDirDeg: 40 },
        { station: "LIEE", time: "2026-11-05T10:05:00Z", windKt: 8, windDirDeg: 50 },
      ],
      wave: [],
    });
    const h = obs.get("LIEE")!;
    expect(h.get("2026-11-05T09:00:00.000Z")).toEqual({ windKt: 6, windDirDeg: 20 });
    // 09:55 e 10:05 a pari distanza: vince il primo
    expect(h.get("2026-11-05T10:00:00.000Z")?.windKt).toBe(7);
    expect(h.size).toBe(2);
  });

  it("calma o variabile: direzione null; valori fuori scala scartati", () => {
    const obs = hourlyObservations({
      wind: [
        { station: "LIEA", time: "2026-11-05T09:00:00Z", windKt: 0, windDirDeg: 0 },
        { station: "LIEA", time: "2026-11-05T10:00:00Z", windKt: 3, windDirDeg: null },
        { station: "LIEA", time: "2026-11-05T11:00:00Z", windKt: 250, windDirDeg: 90 },
      ],
      wave: [
        { station: "6100023", time: "2026-11-05T09:00:00Z", waveM: 0.7 },
        { station: "6100023", time: "2026-11-05T10:00:00Z", waveM: 99 },
        { station: "6100023", time: "2026-11-05T11:00:00Z", waveM: null },
      ],
    });
    expect(obs.get("LIEA")!.get("2026-11-05T09:00:00.000Z")).toEqual({ windKt: 0, windDirDeg: null });
    expect(obs.get("LIEA")!.get("2026-11-05T10:00:00.000Z")!.windDirDeg).toBeNull();
    expect(obs.get("LIEA")!.has("2026-11-05T11:00:00.000Z")).toBe(false);
    expect([...obs.get("6100023")!.keys()]).toEqual(["2026-11-05T09:00:00.000Z"]);
  });
});

describe("directionError", () => {
  it("prende la via più corta attorno ai 360°", () => {
    expect(directionError(350, 10)).toBe(-20);
    expect(directionError(10, 350)).toBe(20);
    expect(directionError(180, 0)).toBe(-180);
    expect(directionError(90, 90)).toBe(0);
  });
});

describe("forecastErrors", () => {
  const file = stationForecast(weather(), marine(), issued);

  it("previsto − osservato per modello, con anticipo dal giro", () => {
    const obs = hourlyObservations({
      wind: [{ station: "LIEA", time: "2026-11-05T09:50:00Z", windKt: 8, windDirDeg: 20 }],
      wave: [{ station: "6100023", time: "2026-11-06T09:00:00Z", waveM: 1 }],
    });
    const rows = forecastErrors(file, obs);
    expect(rows).toHaveLength(2);
    const w = rows.find((r) => r.station_code === "LIEA")!;
    expect(w).toMatchObject({
      valid_time: "2026-11-05T10:00:00.000Z",
      issued_at: "2026-11-05T08:20:00.000Z",
      lead_h: 2,
      obs_wind_kt: 8,
      obs_wind_dir_deg: 20,
      err_wind_kt: 2, // combinato 10
      err_wind_icon2i_kt: 3,
      err_wind_iconeu_kt: 4,
      err_wind_ecmwf_kt: 1,
      err_dir_deg: -30, // 350 contro 20
      err_dir_icon2i_deg: -10,
      err_dir_iconeu_deg: -20,
      err_dir_ecmwf_deg: 160,
      obs_wave_m: null,
      err_wave_cmems_m: null,
    });
    const b = rows.find((r) => r.station_code === "6100023")!;
    expect(b).toMatchObject({ lead_h: 25, obs_wave_m: 1, err_wave_cmems_m: 0.2, err_wave_wam_m: 0.5, obs_wind_kt: null });
  });

  it("modello assente ⇒ null; ore prima del giro mai confrontate", () => {
    const obs = hourlyObservations({
      wind: [
        { station: "LIEA", time: "2026-11-05T08:00:00Z", windKt: 5, windDirDeg: 0 },
        { station: "LIEA", time: "2026-11-07T12:00:00Z", windKt: 5, windDirDeg: 0 },
      ],
      wave: [],
    });
    const rows = forecastErrors(file, obs);
    expect(rows).toHaveLength(1);
    expect(rows[0].lead_h).toBe(52);
    expect(rows[0].err_wind_icon2i_kt).toBeNull();
    expect(rows[0].err_wind_ecmwf_kt).not.toBeNull();
  });

  it("calma: errore di velocità sì, di direzione no", () => {
    const obs = hourlyObservations({
      wind: [{ station: "LIEA", time: "2026-11-05T09:00:00Z", windKt: 0, windDirDeg: 0 }],
      wave: [],
    });
    const [row] = forecastErrors(file, obs);
    expect(row.err_wind_kt).toBe(9);
    expect(row.err_dir_deg).toBeNull();
  });

  it("nessun errore calcolabile ⇒ nessuna riga", () => {
    const empty = { ...file, stations: { LIEA: { windKt: undefined, windDirDeg: undefined } } };
    const obs = hourlyObservations({
      wind: [{ station: "LIEA", time: "2026-11-05T09:00:00Z", windKt: 4, windDirDeg: 0 }],
      wave: [],
    });
    expect(forecastErrors(empty, obs)).toEqual([]);
  });
});

describe("nomi dei file", () => {
  it("andata e ritorno dell'istante del giro", () => {
    const name = forecastFileName("2026-11-05T08:20:13.456Z");
    expect(name).toBe("forecasts/2026-11-05T08-20-13-456Z.json");
    expect(issuedAtFromFileName(name)).toBe(Date.parse("2026-11-05T08:20:13.456Z"));
    expect(issuedAtFromFileName("forecasts/altro.json")).toBeNull();
  });
});
