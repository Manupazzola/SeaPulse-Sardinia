import { describe, expect, it } from "vitest";
import { forecastConfidence } from "./forecastConfidence";

const agr = (level: "buono" | "medio" | "scarso") => ({ level, models: 3 });

describe("forecastConfidence", () => {
  it("accordo buono: i modelli concordano", () => {
    expect(forecastConfidence(agr("buono"), "alta").kind).toBe("concordano");
    expect(forecastConfidence(agr("buono"), "bassa").text).toBe("I modelli concordano");
  });

  it("accordo medio o scarso: previsione incerta, dice che i modelli non concordano", () => {
    for (const level of ["medio", "scarso"] as const) {
      const c = forecastConfidence(agr(level), "alta");
      expect(c.kind).toBe("incerta");
      expect(c.text).toBe("Previsione incerta: i modelli meteo non concordano");
    }
  });

  it("senza accordo (un modello solo) usa l'orizzonte e lo dice", () => {
    const far = forecastConfidence(null, "bassa");
    expect(far.kind).toBe("orizzonte");
    expect(far.text).toContain("un solo modello");
    const near = forecastConfidence(null, "alta");
    expect(near.kind).toBe("orizzonte");
    expect(near.text).toContain("Un solo modello");
    expect(near.text).not.toContain("incerta");
  });
});
