import { describe, expect, it } from "vitest";
import { checkPipelineHealth } from "./healthCheck";
import type { PipelineMarine } from "./openDataMarine";
import type { PipelineWeather } from "./openDataWeather";

const NOW = new Date("2026-10-17T09:00:00Z");
const HOURS = 168;
const fill = (v: number | null) => Array.from({ length: HOURS }, () => v);

function weather(over: Partial<PipelineWeather> = {}): PipelineWeather {
  const s = { windKt: fill(12), windDirDeg: fill(300), cloudPct: fill(10), precipMm: fill(0), tempC: fill(20), weatherCode: fill(0) };
  return { t0: "2026-10-17T00:00", hours: HOURS, runs: { icon2i: "2026-10-17".replace(/-/g, "") + "00", iconeu: "2026101700", ecmwf: "2026101700" }, points: { "cell:1": s, "grid:0": s }, ...over };
}
function marine(over: Partial<PipelineMarine> = {}): PipelineMarine {
  const s = {
    waveHeightM: fill(1), waveDirectionDeg: fill(300), swellWaveHeightM: fill(1), swellWaveDirectionDeg: fill(300),
    swellWavePeriodS: fill(8), windWaveHeightM: fill(0.3), windWaveDirectionDeg: fill(300),
    currentKmh: fill(0.5), currentDirectionDeg: fill(90), seaTemperatureC: fill(21),
  };
  return { t0: "2026-10-17T00:00", hours: HOURS, points: { "cell:1": s, "grid:0": s }, ...over };
}

describe("checkPipelineHealth", () => {
  it("dati buoni: ok", () => {
    expect(checkPipelineHealth(weather(), marine(), NOW)).toEqual({ ok: true, problems: [], warnings: [] });
  });

  it("ICON-2I caduta: dati validi (ok) ma con avviso di ripiego", () => {
    const w = weather({ runs: { icon2i: null, iconeu: "2026101700", ecmwf: "2026101700" }, degraded: ["icon2i"] });
    const r = checkPipelineHealth(w, marine(), NOW);
    expect(r.ok).toBe(true);
    expect(r.warnings.join()).toMatch(/icon2i/);
  });

  it("modello presente ma fermo a una corsa vecchia: degradato, non regolare", () => {
    const w = weather({ runs: { icon2i: "2026101700", iconeu: "2026101500", ecmwf: "2026101700" } });
    const r = checkPipelineHealth(w, marine(), NOW);
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual(["fonte meteo iconeu ferma alla corsa 2026101500"]);
  });

  it("temperatura dell'acqua caduta e dataset in ritiro: degradato", () => {
    const m = marine({ degraded: ["temperatura"], notices: ["Copernicus ritira X"] });
    m.points["cell:1"].seaTemperatureC = fill(null);
    const r = checkPipelineHealth(weather(), m, NOW);
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual(["mare senza temperatura dell'acqua (Copernicus)", "Copernicus ritira X"]);
  });

  it("bollettino vecchio", () => {
    const w = weather({ runs: { icon2i: "2026101500", iconeu: "2026101500", ecmwf: "2026101500" } });
    expect(checkPipelineHealth(w, marine(), NOW).problems.join()).toMatch(/vecchio/);
  });

  it("previsione troppo corta", () => {
    const r = checkPipelineHealth(weather({ hours: 48 }), marine({ hours: 48 }), NOW);
    expect(r.ok).toBe(false);
    expect(r.problems.join()).toMatch(/meteo: solo 48/);
    expect(r.problems.join()).toMatch(/mare: solo 48/);
  });

  it("onde vuote sulle celle degli spot", () => {
    const m = marine();
    m.points["cell:1"].waveHeightM = fill(null);
    expect(checkPipelineHealth(weather(), m, NOW).problems.join()).toMatch(/onde: 0%/);
  });

  it("nessuna cella degli spot", () => {
    const w = weather();
    delete w.points["cell:1"];
    expect(checkPipelineHealth(w, marine(), NOW).problems.join()).toMatch(/nessuna cella/);
  });

  it("valori assurdi", () => {
    const w = weather();
    w.points["grid:0"] = { ...w.points["grid:0"], windKt: fill(400) };
    const m = marine();
    m.points["cell:1"] = { ...m.points["cell:1"], seaTemperatureC: fill(-40) };
    const r = checkPipelineHealth(w, m, NOW);
    expect(r.problems.join()).toMatch(/vento \(kt\)/);
    expect(r.problems.join()).toMatch(/temperatura del mare/);
  });

  it("buchi sotto il 90% falliscono, sopra passano", () => {
    const w = weather();
    const gappy = fill(12);
    for (let i = 9; i < 9 + 5; i++) gappy[i] = null; // 5 su 24 ≈ 79%
    w.points["cell:1"].windKt = gappy;
    expect(checkPipelineHealth(w, marine(), NOW).problems.join()).toMatch(/vento: 79%/);
    gappy.fill(12);
    gappy[10] = null; // 23/24 ≈ 96%
    expect(checkPipelineHealth(w, marine(), NOW).ok).toBe(true);
  });
});
