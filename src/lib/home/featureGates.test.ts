import { describe, expect, it } from "vitest";
import { FEATURE_GATES, isFeatureUnlocked } from "./featureGates";

describe("featureGates", () => {
  it("finestre migliori, cam e dettaglio orario: solo per chi ha un account (decisione dell'autore 02/01/2027)", () => {
    for (const feature of ["bestWindows", "webcams", "hourlyDetail"] as const) {
      expect(isFeatureUnlocked(feature, false)).toBe(false);
      expect(isFeatureUnlocked(feature, true)).toBe(true);
    }
  });

  it("nuvole e pioggia sono aperte a tutti: nessun altro interruttore", () => {
    expect(Object.keys(FEATURE_GATES)).toEqual(["bestWindows", "webcams", "hourlyDetail"]);
  });

  it("la sicurezza non si chiude mai: nessun interruttore su semafori, avvisi o giorni di previsione", () => {
    // Il lucchetto morbido (SoftLock) accetta solo queste chiavi: se qualcuno ne
    // aggiunge una che riguarda la sicurezza, questo test lo ferma.
    for (const key of Object.keys(FEATURE_GATES)) {
      expect(key).not.toMatch(/risk|semafor|traffic|thunder|temporal|storm|alert|avvis|warning|forecast|giorni|days|rain|pioggia/i);
    }
  });
});
