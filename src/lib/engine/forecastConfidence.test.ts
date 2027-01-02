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

  it("se la frase dice «Previsione incerta» il livello non è mai «alta»", () => {
    for (const agreement of [agr("buono"), agr("medio"), agr("scarso"), null])
      for (const level of ["alta", "media", "bassa"] as const)
        for (const missing of [undefined, { names: ["ICON-EU"], left: 1 }, { names: ["ECMWF"], left: 0 }]) {
          const c = forecastConfidence(agreement, level, missing);
          if (/incerta|Nessun modello/.test(c.text)) expect(c.reliability).not.toBe("alta");
          else expect(c.reliability).toBe(level);
          if (level !== "alta") expect(c.reliability).toBe(level);
        }
  });

  it("manca un modello caduto: lo dice sempre, mai solo «I modelli concordano»", () => {
    const missing = { names: ["ICON-EU"], left: 2 };
    const two = { level: "buono" as const, models: 2 };
    expect(forecastConfidence(two, "alta", missing)).toEqual({
      kind: "parziale",
      text: "Concordano 2 modelli su 3: ICON-EU non è arrivato",
      reliability: "alta",
    });
    expect(forecastConfidence(agr("scarso"), "alta", missing).text).toContain("ICON-EU non è arrivato");
    expect(forecastConfidence(null, "bassa", { names: ["ICON-EU"], left: 1 }).text).toContain("ICON-EU non è arrivato");
    expect(forecastConfidence(null, "bassa", { names: ["ECMWF"], left: 0 }).text).toContain("Nessun modello");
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
