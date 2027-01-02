import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { diffRows, parseWebcamData, resolveSpotLinks, WEBCAMS_JSON_PATH, type DbSpot } from "./webcamData";

const cam = (codice: string, extra: object = {}) => ({
  codice, nome: `Cam ${codice}`, proprietario: "Gestore", url: `https://esempio.it/${codice}`, lat: 40, lng: 8,
  tipo: "video_live", frequenza: "continuo", categoria: "link esterno", note_legali: "nota",
  termini_url: "https://esempio.it/privacy", verificato_il: "2026-12-30", ...extra,
});
const link = (codice_spot: string, webcam: string, extra: object = {}) => ({
  spot: codice_spot.toUpperCase(), codice_spot, webcam, distanza_km: 1.2, copertura: "diretta", nota_mare: "onde", ...extra,
});
const spot = (id: number, slug: string, extra: Partial<DbSpot> = {}): DbSpot => ({
  id, slug, name: slug.toUpperCase(), visibility: "pubblico", archived_at: null, ...extra,
});

describe("parseWebcamData", () => {
  it("«permesso da chiedere» e «da evitare» restano fuori, con i loro collegamenti", () => {
    const out = parseWebcamData({
      webcams: [cam("a"), cam("b", { categoria: "permesso da chiedere" }), cam("c", { categoria: "da evitare" })],
      collegamenti: [link("uno", "a"), link("uno", "b"), link("due", "c")],
    });
    expect(out.errors).toEqual([]);
    expect(out.webcams.map((w) => w.codice)).toEqual(["a"]);
    expect(out.links.map((l) => l.webcam)).toEqual(["a"]);
    expect(out.discarded.map((d) => [d.codice, d.links])).toEqual([["b", 1], ["c", 1]]);
  });

  it("una cam incompleta si scarta e si dice perché", () => {
    const out = parseWebcamData({ webcams: [cam("a", { proprietario: "" })], collegamenti: [link("uno", "a")] });
    expect(out).toMatchObject({ webcams: [], links: [], errors: [], discarded: [{ codice: "a", reason: "incompleta: proprietario" }] });
  });

  it.each([
    ["url non https", { webcams: [cam("a", { url: "http://esempio.it" })], collegamenti: [] }],
    ["codice ripetuto", { webcams: [cam("a"), cam("a", { url: "https://esempio.it/x" })], collegamenti: [] }],
    ["url ripetuto", { webcams: [cam("a"), cam("b", { url: "https://esempio.it/a" })], collegamenti: [] }],
    ["distanza non ammessa", { webcams: [cam("a")], collegamenti: [link("uno", "a", { distanza_km: 31 })] }],
    ["copertura non ammessa", { webcams: [cam("a")], collegamenti: [link("uno", "a", { copertura: "boh" })] }],
    ["cam inesistente", { webcams: [cam("a")], collegamenti: [link("uno", "z")] }],
    ["Mancano gli elenchi", {}],
  ])("%s: errore, non si scrive niente", (message, json) => {
    expect(parseWebcamData(json).errors.join()).toContain(message);
  });
});

describe("resolveSpotLinks", () => {
  const { links } = parseWebcamData({ webcams: [cam("a")], collegamenti: ["uno", "due", "tre"].map((s) => link(s, "a")) });

  it("spot archiviati e nascosti saltati: si conta quanti, mai quali", () => {
    const out = resolveSpotLinks(links, [
      spot(1, "uno"), spot(2, "due", { archived_at: "2026-01-01", name: "Altro" }), spot(3, "tre", { visibility: "nascosto" }),
    ]);
    expect(out.resolved.map((l) => l.spotId)).toEqual([1]);
    expect(out.notPublic).toBe(2);
    expect(out.errors).toEqual([]);
  });

  it("spot inesistente o con un altro nome: errore", () => {
    expect(resolveSpotLinks(links, [spot(1, "uno", { name: "Altro" }), spot(2, "due")]).errors).toHaveLength(2);
  });
});

describe("diffRows", () => {
  const key = (r: { k: string; v: number }) => r.k;
  it("stesso file due volte: nessuna modifica", () => {
    const rows = [{ k: "a", v: 1 }, { k: "b", v: 2 }];
    expect(diffRows(rows, structuredClone(rows), key)).toEqual({ added: [], changed: [], removed: [] });
  });
  it("aggiunta, corretta e tolta dal file", () => {
    const out = diffRows([{ k: "a", v: 9 }, { k: "c", v: 3 }], [{ k: "a", v: 1 }, { k: "b", v: 2 }], key);
    expect([out.added, out.changed, out.removed].map((d) => d.map(key))).toEqual([["c"], ["a"], ["b"]]);
  });
});

describe("data/webcams.json", () => {
  const raw = JSON.parse(readFileSync(WEBCAMS_JSON_PATH, "utf8"));
  const data = parseWebcamData(raw);
  it("28 cam, 62 collegamenti, 46 spot con cam e 1 senza", () => {
    expect(data.errors).toEqual([]);
    expect(data.discarded).toEqual([]);
    expect(data.webcams).toHaveLength(28);
    expect(data.links).toHaveLength(62);
    expect(new Set(data.links.map((l) => l.spotSlug)).size).toBe(46);
    expect(raw.spot_senza_cam).toHaveLength(1);
  });
  it("ogni cam serve almeno uno spot", () => {
    expect(new Set(data.links.map((l) => l.webcam)).size).toBe(28);
  });
});
