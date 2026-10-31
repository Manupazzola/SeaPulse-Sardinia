import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { gridCellFor, parseSpotSheet } from "./spotSheet";

const TEMPLATE = readFileSync(join(__dirname, "../../../COSE DA UMANO/Schede spot/_MODELLO.txt"), "utf8");

/** Il modello con i campi compilati (valori di prova, non uno spot vero). */
function filled(values: Record<string, string>): string {
  return TEMPLATE.replace(/^([a-z_]+):[^\n]*$/gm, (line, field: string) =>
    field in values ? `${field}: ${values[field]}` : line,
  );
}

const COMPLETE = {
  nome: "Spot di prova",
  codice: "spot-di-prova",
  latitudine: "40,8389",
  longitudine: "8.4028",
  macro_zona: "nord",
  orientamento_costa_gradi: "10",
  swell_direzioni_etichetta: "NW-N",
  swell_da_gradi: "315",
  swell_a_gradi: "360",
  fondale: "sabbia/roccia",
  schermatura_asinara: "si",
  visibilita: "pubblico",
  note: "Scogli a destra.",
  pericoli_particolari: "nessuno",
};

describe("parseSpotSheet", () => {
  it("il modello vuoto non passa e dice cosa manca", () => {
    const result = parseSpotSheet(TEMPLATE);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain('manca "nome"');
      expect(result.errors).toContain('manca "pericoli_particolari"');
      expect(result.errors.some((e) => e.includes("sconosciuto"))).toBe(false); // modello e lettore allineati
    }
  });

  it("scheda completa: virgola decimale, sì senza accento, 360 come fine settore", () => {
    const result = parseSpotSheet(filled(COMPLETE));
    expect(result).toEqual({
      ok: true,
      sources: null,
      row: {
        slug: "spot-di-prova",
        name: "Spot di prova",
        lat: 40.8389,
        lng: 8.4028,
        bearing_deg: 10,
        swell_window_label: "NW-N",
        swell_window_min_deg: 315,
        swell_window_max_deg: 360,
        swell_window_wraps: false,
        bottom_type: "sabbia/roccia",
        visibility: "pubblico",
        notes: "Scogli a destra.",
        has_asinara_shielding: true,
        macro_zone: "nord",
        webcam_url: null,
        webcam_fonte: null,
      },
    });
  });

  it("settore che passa per il nord: wraps; 0 come fine vale 360", () => {
    const across = parseSpotSheet(filled({ ...COMPLETE, swell_da_gradi: "337,5", swell_a_gradi: "20" }));
    expect(across.ok && across.row.swell_window_wraps).toBe(true);
    expect(across.ok && across.row.swell_window_min_deg).toBe(337.5);
    const toNorth = parseSpotSheet(filled({ ...COMPLETE, swell_a_gradi: "0" }));
    expect(toNorth.ok && [toNorth.row.swell_window_max_deg, toNorth.row.swell_window_wraps]).toEqual([360, false]);
  });

  it("note su più righe", () => {
    const text = filled(COMPLETE).replace("note: Scogli a destra.", "note: Scogli a destra.\nCorrente verso il porto.");
    const result = parseSpotSheet(text);
    expect(result.ok && result.row.notes).toBe("Scogli a destra. Corrente verso il porto.");
  });

  it('"non so" e valori strani fermano l\'inserimento', () => {
    const result = parseSpotSheet(
      filled({
        ...COMPLETE,
        latitudine: "non so",
        longitudine: "18.4", // fuori dalla Sardegna
        orientamento_costa_gradi: "10,5",
        fondale: "ghiaia",
        swell_a_gradi: "315",
        codice: "Scoglio Lungo",
        webcam_url: "http://esempio.it",
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain('manca "latitudine"');
      expect(result.errors.some((e) => e.startsWith('"longitudine" non valido'))).toBe(true);
      expect(result.errors.some((e) => e.startsWith('"orientamento_costa_gradi" deve essere'))).toBe(true);
      expect(result.errors.some((e) => e.startsWith('"fondale" non valido'))).toBe(true);
      expect(result.errors.some((e) => e.startsWith("settore swell vuoto"))).toBe(true);
      expect(result.errors.some((e) => e.startsWith('"codice" non valido'))).toBe(true);
      expect(result.errors.some((e) => e.startsWith('"webcam_url"'))).toBe(true);
    }
  });

  it("pericoli particolari senza regola nel motore: non entra (mostrerebbe un verde sbagliato)", () => {
    const result = parseSpotSheet(filled({ ...COMPLETE, pericoli_particolari: "Beginner rosso con maestrale > 15 kt" }));
    expect(result.ok).toBe(false);
    // con la regola già nel motore (Torretta) passa
    const torretta = parseSpotSheet(
      filled({ ...COMPLETE, codice: "platamona-torretta", pericoli_particolari: "corrente col maestrale" }),
    );
    expect(torretta.ok).toBe(true);
  });

  it("campo con errore di battitura", () => {
    const result = parseSpotSheet(filled(COMPLETE).replace("fondale:", "fondal:"));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toContain('campo sconosciuto "fondal" (errore di battitura?)');
  });
});

describe("gridCellFor", () => {
  it("arrotonda a 0,1° come le celle del seed", () => {
    expect(gridCellFor(39.2051, 9.1668)).toEqual({ lat: 39.2, lng: 9.2 }); // Poetto
    expect(gridCellFor(40.918954, 8.777462)).toEqual({ lat: 40.9, lng: 8.8 }); // La Ciaccia
  });
});
