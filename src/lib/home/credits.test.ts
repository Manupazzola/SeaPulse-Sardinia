import { describe, expect, it } from "vitest";
import {
  DATA_CREDITS,
  DATA_CREDITS_HTML,
  DATA_CREDITS_SHORT,
  DATA_LICENSE_TEXT,
  MODEL_HORIZONS_TEXT,
  SOURCE_GROUPS,
} from "./credits";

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

describe("crediti: forma corta e pagina delle fonti", () => {
  const sources = SOURCE_GROUPS.flatMap((g) => g.sources);

  it("la forma corta nomina tutte le fonti dei dati", () => {
    expect(DATA_CREDITS_SHORT).toBe("ItaliaMeteo–Arpae, DWD, ECMWF, Copernicus Marine");
  });

  it("la mappa mostra sempre le diciture complete (la scheda ha solo i nomi)", () => {
    for (const c of DATA_CREDITS) expect(DATA_CREDITS_HTML).toContain(c.label);
  });

  it("la pagina delle fonti riporta ogni dicitura dei dati così com'è", () => {
    const attributions = sources.map((s) => s.attribution);
    for (const c of DATA_CREDITS) expect(attributions).toContain(c.label);
  });

  it("ogni fonte ha dicitura, licenza e link https", () => {
    for (const s of sources) {
      expect(s.attribution.length).toBeGreaterThan(3);
      expect(s.license.length).toBeGreaterThan(3);
      expect(s.url).toMatch(/^https:\/\//);
      expect(s.licenseUrl).toMatch(/^https:\/\//);
    }
  });

  it("ci sono anche le fonti della mappa", () => {
    const names = sources.map((s) => s.name);
    expect(names).toEqual(expect.arrayContaining(["Sentinel-2", "Ortofoto costa 2022", "OpenStreetMap"]));
  });
});
