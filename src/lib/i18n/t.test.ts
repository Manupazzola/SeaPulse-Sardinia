import { describe, expect, it as test } from "vitest";
import { en } from "./en";
import { it } from "./it";
import { formatFixed, formatNumber, t, tParts } from "./t";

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

describe("formatFixed", () => {
  test("decimali fissi, separatore della lingua", () => {
    expect(formatFixed(1)).toBe("1,0");
    expect(formatFixed(0.86)).toBe("0,9");
    expect(formatFixed(0.86, 1, "en")).toBe("0.9");
  });
});

describe("tParts", () => {
  test("mette il segnaposto al suo posto, senza spezzare la frase", () => {
    const strong = { tag: "strong" };
    expect(tParts("sheet.session.alreadyActive", { spot: strong })).toEqual([
      "Hai già una sessione in corso a ",
      strong,
      ".",
    ]);
  });
});

/** Segnaposto `{nome}` di una frase, in ordine alfabetico. */
function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

describe("catalogo inglese (bozza, non attiva)", () => {
  test("stesse chiavi dell'italiano", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(it).sort());
  });

  test("ogni frase ha gli stessi segnaposto dell'italiano", () => {
    for (const key of Object.keys(it) as (keyof typeof it)[]) {
      expect({ key, ph: placeholders(en[key]) }).toEqual({ key, ph: placeholders(it[key]) });
    }
  });

  test("nessuna frase vuota", () => {
    for (const text of [...Object.values(it), ...Object.values(en)]) expect(text.trim()).not.toBe("");
  });

  test("il verde non dice mai 'safe'", () => {
    for (const text of Object.values(en)) expect(text.toLowerCase()).not.toMatch(/\bsafe/);
  });

  test("t() in inglese usa il punto decimale", () => {
    expect(t("summary.organizzato", { height: 0.8, wind: "wind" }, "en")).toBe("0.8 m clean waves, wind.");
  });
});
