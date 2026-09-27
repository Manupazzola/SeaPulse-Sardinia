import { describe, expect, it } from "vitest";
import { hasHail, isThunderstorm, thunderAlert } from "./thunderstorm";

describe("isThunderstorm / hasHail", () => {
  it("riconosce i codici WMO 95, 96, 99", () => {
    expect([95, 96, 99].every(isThunderstorm)).toBe(true);
    expect([0, 3, 61, 80, 82, null].some(isThunderstorm)).toBe(false);
    expect(hasHail(95)).toBe(false);
    expect(hasHail(96) && hasHail(99)).toBe(true);
  });
});

describe("thunderAlert", () => {
  it("nessun temporale → nessun avviso", () => {
    expect(thunderAlert([0, 1, 2, 3, 61, 61, 3])).toBeNull();
  });

  it("temporale all'ora scelta → 'now', con la durata del blocco", () => {
    expect(thunderAlert([95, 95, 3, 95])).toEqual({ kind: "now", fromOffset: 0, toOffset: 1, hail: false });
  });

  it("temporale nelle ore dopo → 'soon', segnala la grandine", () => {
    expect(thunderAlert([3, 61, 95, 99, 3])).toEqual({ kind: "soon", fromOffset: 2, toOffset: 3, hail: true });
  });

  it("oltre le 6 ore non avvisa", () => {
    expect(thunderAlert([0, 0, 0, 0, 0, 0, 0, 95])).toBeNull();
    expect(thunderAlert([0, 0, 0, 0, 0, 0, 95])?.kind).toBe("soon");
  });
});
