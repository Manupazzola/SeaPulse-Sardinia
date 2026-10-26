import { describe, expect, it } from "vitest";
import { DATA_CREDITS, DATA_CREDITS_HTML, DATA_LICENSE_TEXT, MODEL_HORIZONS_TEXT } from "./credits";

describe("crediti: modelli per orizzonte", () => {
  it("nomina i tre modelli meteo nell'ordine delle fasce e il mare", () => {
    expect(MODEL_HORIZONS_TEXT).toBe(
      "Vento e meteo: 0–3 giorni ICON-2I, 3–5 giorni ICON-EU, 5–8 giorni ECMWF. Mare: Copernicus Marine.",
    );
  });
  it("l'attribuzione della mappa include le fasce", () => {
    expect(DATA_CREDITS_HTML).toContain(MODEL_HORIZONS_TEXT);
  });

  it("cita ogni fonte con la dicitura richiesta e la licenza", () => {
    const labels = DATA_CREDITS.map((c) => c.label);
    expect(labels).toContain("Agenzia ItaliaMeteo in cooperation with Arpae Emilia-Romagna Idro-Meteo-Clima Service");
    expect(labels).toContain("Datenbasis: Deutscher Wetterdienst, eigene Bearbeitung");
    expect(labels).toContain("E.U. Copernicus Marine Service Information");
    expect(DATA_CREDITS_HTML).toContain(DATA_LICENSE_TEXT);
  });
});
