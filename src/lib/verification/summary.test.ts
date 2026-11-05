import { describe, expect, it } from "vitest";
import { stationsWithData, summaryFor, type ErrorSummaryRow } from "./summary";

const rows: ErrorSummaryRow[] = [
  { station_code: "LIEE", lead_bin: 0, quantity: "wind_kt", model: "ecmwf", n: 40, bias: -1.2, mae: 2.5 },
  { station_code: "LIEE", lead_bin: 0, quantity: "wind_kt", model: "combined", n: 42, bias: 0.4, mae: 1.9 },
  { station_code: "LIEE", lead_bin: 1, quantity: "wind_kt", model: "combined", n: 30, bias: 0.8, mae: 2.4 },
  { station_code: "6100023", lead_bin: 0, quantity: "wave_m", model: "wam", n: 20, bias: 0.3, mae: 0.35 },
];

describe("summaryFor", () => {
  it("una riga per modello nell'ordine dato, '—' dove manca", () => {
    expect(summaryFor(rows, "LIEE", 0, "wind_kt", ["combined", "icon2i", "ecmwf"])).toEqual([
      { model: "combined", n: 42, bias: 0.4, mae: 1.9 },
      { model: "icon2i", n: 0, bias: null, mae: null },
      { model: "ecmwf", n: 40, bias: -1.2, mae: 2.5 },
    ]);
  });

  it("separa le fasce di anticipo", () => {
    expect(summaryFor(rows, "LIEE", 1, "wind_kt", ["combined"])[0].mae).toBe(2.4);
  });
});

describe("stationsWithData", () => {
  it("solo le stazioni con dati, nell'ordine fisso", () => {
    expect(stationsWithData(rows).map((s) => s.code)).toEqual(["LIEE", "6100023"]);
  });
});
