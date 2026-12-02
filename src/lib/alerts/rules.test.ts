import { describe, expect, it } from "vitest";
import { t } from "@/lib/i18n/t";
import { ALERT_COLORS, ALERT_DAYS_AHEAD, ALERT_MIN_HOURS, ALERT_ON_CANCEL } from "./rules";

/**
 * La spiegazione nell'account ("Avvisi sui tuoi spot") deve dire le stesse
 * regole del calcolo. Ore e giorni le prende già dalle costanti; colori e
 * annullamento sono parole della frase: se cambiano le regole, questo test
 * obbliga a riscriverla.
 */
describe("testo degli avvisi allineato alle regole", () => {
  const body = t("alerts.body", { hours: ALERT_MIN_HOURS, days: ALERT_DAYS_AHEAD });

  it("dice ore e giorni delle regole", () => {
    expect(body).toContain(`${ALERT_MIN_HOURS} ore`);
    expect(body).toContain(`${ALERT_DAYS_AHEAD} giorni`);
  });

  it("nomina esattamente i colori che fanno scattare l'avviso", () => {
    for (const color of ["verde", "giallo", "rosso"] as const) {
      expect(body.includes(color)).toBe(ALERT_COLORS.includes(color));
    }
  });

  it("dice dell'annullamento solo se c'è", () => {
    expect(body.includes("sparisce")).toBe(ALERT_ON_CANCEL);
  });

  it("ricorda che è una previsione", () => {
    expect(body).toContain("previsione");
  });
});
