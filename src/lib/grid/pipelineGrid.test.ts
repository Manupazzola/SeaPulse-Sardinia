import { describe, expect, it } from "vitest";
import { isPipelineGridFresh, WAVES_MAX_AGE_MS } from "./pipelineGrid";

const at = (iso: string) => Date.parse(iso);

describe("isPipelineGridFresh", () => {
  it("meteo: limite di 36 h da t0", () => {
    expect(isPipelineGridFresh("2026-11-01T12", at("2026-11-02T23:59:00Z"))).toBe(true);
    expect(isPipelineGridFresh("2026-11-01T12", at("2026-11-03T00:00:00Z"))).toBe(false);
  });

  it("onde: il giro di ieri sera resta valido nel pomeriggio, finché arriva il giro in ritardo", () => {
    // t0 = mezzanotte del giorno del giro serale (23:32 UTC del 01/11)
    expect(isPipelineGridFresh("2026-11-01T00", at("2026-11-02T14:24:00Z"), WAVES_MAX_AGE_MS)).toBe(true);
    expect(isPipelineGridFresh("2026-11-01T00", at("2026-11-02T14:24:00Z"))).toBe(false);
  });

  it("onde: ferma se manca un giorno intero di giri", () => {
    expect(isPipelineGridFresh("2026-11-01T00", at("2026-11-03T00:00:00Z"), WAVES_MAX_AGE_MS)).toBe(false);
  });

  it("t0 nel futuro non è valido", () => {
    expect(isPipelineGridFresh("2026-11-03T00", at("2026-11-02T14:00:00Z"), WAVES_MAX_AGE_MS)).toBe(false);
  });
});
