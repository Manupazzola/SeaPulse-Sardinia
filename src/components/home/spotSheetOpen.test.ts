import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Scheda spot "5 secondi" (S3, 12/11/2026): ciò che serve per decidere se entrare in
 * acqua resta aperto a chiunque, senza account. Questa guardia legge il sorgente di
 * SpotSheet.tsx e fallisce se uno dei sette elementi finisce dentro un lucchetto
 * (`SoftLock`) o sparisce dalla scheda.
 */
const SOURCE = readFileSync(join(__dirname, "SpotSheet.tsx"), "utf8");

/** Pezzo di sorgente che riconosce ogni elemento della scheda "5 secondi". */
const ALWAYS_OPEN: Record<string, string> = {
  "doppio semaforo": "data.verdicts[level]",
  frase: "data.summaryPhrase",
  "onda e periodo": 't("metric.wave")',
  periodo: 't("metric.period"',
  vento: 't("metric.wind")',
  energia: 't("metric.energy")',
  "temperatura dell'acqua": 't("metric.water")',
  affidabilità: 't("sheet.reliability")',
  "accordo tra modelli": "forecastConfidence(",
};

/** Tutto ciò che sta tra <SoftLock …> e </SoftLock>. */
function lockedSource(): string {
  return [...SOURCE.matchAll(/<SoftLock\b[\s\S]*?<\/SoftLock>/g)].map((m) => m[0]).join("\n");
}

describe("scheda spot: i dati per decidere sono aperti a tutti", () => {
  it.each(Object.entries(ALWAYS_OPEN))("%s è nella scheda", (_name, marker) => {
    expect(SOURCE).toContain(marker);
  });

  it.each(Object.entries(ALWAYS_OPEN))("%s non è dietro un lucchetto", (_name, marker) => {
    expect(lockedSource()).not.toContain(marker);
  });

  it("nuvole e pioggia sono aperte; i lucchetti stanno solo su finestre migliori, cam e dettaglio orario", () => {
    expect(SOURCE).toContain('t("metric.clouds")');
    expect(SOURCE).toContain('t("metric.rain")');
    expect(SOURCE).not.toContain("<SoftLock");
    expect(SOURCE.match(/isFeatureUnlocked\([^)]*\)/g)).toEqual(['isFeatureUnlocked("hourlyDetail", loggedIn)']);
  });

  it("l'affidabilità viene prima delle metriche e delle recensioni (primo schermo)", () => {
    const reliability = SOURCE.indexOf('t("sheet.reliability")');
    expect(reliability).toBeGreaterThan(SOURCE.indexOf("data.summaryPhrase"));
    expect(reliability).toBeLessThan(SOURCE.indexOf('t("metric.wave")'));
    expect(reliability).toBeLessThan(SOURCE.indexOf("<SpotReviewsPreview"));
  });
});
