import { describe, expect, it } from "vitest";
import { FEATURE_GATES, isFeatureUnlocked } from "./featureGates";

describe("featureGates", () => {
  it("nuvole e pioggia: solo per chi ha un account (decisione dell'autore 27/10)", () => {
    expect(isFeatureUnlocked("cloudsRain", false)).toBe(false);
    expect(isFeatureUnlocked("cloudsRain", true)).toBe(true);
  });

  it("la sicurezza non si chiude mai: nessun interruttore su semafori, avvisi o giorni di previsione", () => {
    // Il lucchetto morbido (SoftLock) accetta solo queste chiavi: se qualcuno ne
    // aggiunge una che riguarda la sicurezza, questo test lo ferma.
    for (const key of Object.keys(FEATURE_GATES)) {
      expect(key).not.toMatch(/risk|semafor|traffic|thunder|temporal|storm|alert|avvis|warning|forecast|giorni|days|window|finestr/i);
    }
  });
});
