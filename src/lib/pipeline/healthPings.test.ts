import { describe, expect, it } from "vitest";
import type { HealthResult } from "./healthCheck";
import { planPings } from "./healthPings";

const good: HealthResult = { ok: true, problems: [], warnings: [] };
const degraded: HealthResult = { ok: true, problems: [], warnings: ["fonte meteo iconeu caduta"] };
const failed: HealthResult = { ok: false, problems: ["onde: 0%"], warnings: [] };
const urls = (phase: "prima" | "dopo", h: HealthResult, second: string | null) =>
  planPings(phase, h, { main: "M", degraded: second }).map((p) => p.url);

describe("planPings", () => {
  it("regolare: ping solo a giro finito", () => {
    expect(urls("prima", good, null)).toEqual([]);
    expect(urls("dopo", good, null)).toEqual(["M"]);
    expect(urls("dopo", good, "D")).toEqual(["M", "D"]);
  });
  it("degradato: allarme sempre, sul secondo controllo se c'è, altrimenti sul principale", () => {
    expect(urls("dopo", degraded, null)).toEqual(["M/fail"]);
    expect(urls("dopo", degraded, "D")).toEqual(["M", "D/fail"]);
    expect(planPings("dopo", degraded, { main: "M", degraded: null })[0].body).toMatch(/DEGRADATO[\s\S]*iconeu/);
  });
  it("fallito: allarme prima di scrivere, con i motivi", () => {
    expect(urls("prima", failed, "D")).toEqual(["M/fail"]);
    expect(planPings("prima", failed, { main: "M", degraded: null })[0].body).toContain("onde: 0%");
  });
  it("prove su dev, senza indirizzo: nessuna segnalazione", () => {
    expect(planPings("dopo", degraded, { main: null, degraded: null })).toEqual([]);
  });
});
