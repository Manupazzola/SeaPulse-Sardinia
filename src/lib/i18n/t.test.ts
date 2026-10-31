import { describe, expect, it as test } from "vitest";
import { it } from "./it";
import { formatNumber, t } from "./t";

describe("t", () => {
  test("riempie i segnaposto e scrive i numeri all'italiana", () => {
    expect(t("summary.organizzato", { height: 0.8, wind: "vento" })).toBe("Onda 0,8 m pulita, vento.");
    expect(t("summary.wind", { speed: 12, direction: "onshore" })).toBe("vento 12 kt onshore");
  });

  test("senza parametri restituisce la frase così com'è", () => {
    expect(t("risk.verde.meaning")).toBe("condizioni adatte");
  });

  test("un segnaposto senza valore resta visibile", () => {
    expect(t("freshness.processed")).toBe("Dati elaborati il {moment}");
  });
});

describe("formatNumber", () => {
  test("al massimo un decimale, virgola, niente ,0", () => {
    expect(formatNumber(0.86)).toBe("0,9");
    expect(formatNumber(2)).toBe("2");
    expect(formatNumber(1.04)).toBe("1");
    expect(formatNumber(12.5)).toBe("12,5");
  });
});

describe("catalogo italiano", () => {
  test("il verde non dice mai 'sicuro' (decisione dell'autore, 31/10/2026)", () => {
    for (const text of Object.values(it)) expect(text.toLowerCase()).not.toMatch(/sicur/);
  });
});
