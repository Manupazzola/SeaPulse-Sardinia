import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { HomeSpot } from "@/lib/home/useHomeData";
import { sunOfDay, type HourRisk } from "@/lib/engine/topSpots";
import { decodeDriveTable } from "@/lib/home/driveTimes";
import { PanelBody } from "./TopSpotsPill";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-30T13:05:00Z"); // 14:05 in Italia
const spot = (id: number, name: string, extra: Partial<HomeSpot> = {}): HomeSpot => ({
  id, slug: `s${id}`, name, lat: 40.7, lng: 8.3, visibility: "pubblico", ...extra,
});
const SPOTS = [spot(1, "Porto Ferro"), spot(2, "Segreto", { archived: true }), spot(3, "Rosso Beginner")];
const hours = (b: "verde" | "giallo" | "rosso", s: "verde" | "giallo" | "rosso") =>
  new Map<number, HourRisk>(
    Array.from({ length: 36 }, (_, i) => [
      Date.parse("2026-12-30T13:00:00Z") + i * HOUR,
      { colors: { principiante: b, praticante: s }, scores: { principiante: 1, praticante: 0 }, waveHeightM: 1.2 },
    ]),
  );
const bySpot = new Map([[1, hours("giallo", "verde")], [2, hours("verde", "verde")], [3, hours("rosso", "verde")]]);
const one = (minutes: number) => btoa(String.fromCharCode(...Array(4).fill(minutes)));
const table = decodeDriveTable({
  osm: "", lat0: 40, lng0: 8, stepLat: 1, stepLng: 1, rows: 2, cols: 2, unitMin: 1,
  spots: { s1: one(35), s2: one(5), s3: one(20) },
});
const HERE = { lat: 40.5, lng: 8.5, atMs: NOW };

type Props = Parameters<typeof PanelBody>[0];
const render = (props: Partial<Props> = {}) =>
  renderToStaticMarkup(
    createElement(PanelBody, {
      spots: SPOTS, hours: { loading: false, error: null, bySpot }, table, tableLoading: false, position: HERE,
      favoriteIds: null, level: "principiante", onLevel: () => {}, limit: 60, onLimit: () => {}, nowMs: NOW,
      departMs: NOW, leavingNow: true, onSelect: () => {}, ...props,
    }),
  ).replace(/<svg.*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("pannello Spot migliori", () => {
  it("la riga dice tutto: due semafori, onda, guida, arrivo, fino a quando, tramonto, luce", () => {
    const text = render();
    const { sunsetMs } = sunOfDay(40.7, 8.3, NOW);
    const sunset = new Date(sunsetMs + HOUR).toISOString().slice(11, 16);
    for (const part of ["Porto Ferro", "onda 1,2 m", "Beginner giallo", "Surfer verde", "35 min di auto", "arrivi 14:40", "al limite fino al tramonto", `tramonto ${sunset}`, "di luce all'arrivo".replace("'", "&#x27;")])
      expect(text).toContain(part);
    expect(text).not.toMatch(/\d+h\b/);
  });

  it("il selettore cambia la classifica, i due semafori restano", () => {
    expect(render()).not.toContain("Rosso Beginner");
    const surfer = render({ level: "praticante" });
    expect(surfer).toContain("Rosso Beginner");
    expect(surfer).toContain("Beginner rosso");
    expect(surfer).toContain("buono fino al tramonto");
  });

  it("spot archiviato mai presente, nemmeno tra i preferiti", () => {
    for (const props of [{}, { position: null }, { table: null }, { departMs: NOW + 8 * HOUR }, { favoriteIds: new Set([1, 2, 3]) }])
      expect(render(props)).not.toContain("Segreto");
  });

  it("posizione rifiutata: classifica dell'isola, con quello che si perde", () => {
    const text = render({ position: null });
    expect(text).toContain("I migliori dell&#x27;isola");
    expect(text).toContain("Porto Ferro");
    expect(text).toContain("Senza la tua posizione mancano tempo di guida e ora di arrivo.");
    expect(text).not.toContain("di auto");
    expect(text).not.toContain("arrivi");
  });

  it("tempi di guida non disponibili: stima dichiarata, mai un tempo di guida", () => {
    const text = render({ table: null });
    expect(text).toContain("in linea d&#x27;aria (stima)");
    expect(text).toContain("arrivo stimato");
    expect(text).toContain("Tempi di guida non disponibili");
    expect(text).not.toContain("di auto");
  });

  it("di notte il piano per l'alba, con l'ora di partenza", () => {
    const text = render({ departMs: NOW + 8 * HOUR, nowMs: NOW + 8 * HOUR });
    expect(text).toContain("Piano per l&#x27;alba, domani");
    expect(render({ departMs: NOW + 8 * HOUR, nowMs: NOW + 8 * HOUR, limit: 30 })).toContain("Piano per l&#x27;alba, domani");
    expect(text).toMatch(/parti alle 0\d:\d\d/);
    expect(text).toMatch(/in acqua alle 0\d:\d\d/);
  });

  it("fuori dalla Sardegna niente tempi di guida", () => {
    expect(render({ position: { lat: 41.9, lng: 12.5, atMs: NOW } })).toContain("Sei fuori dalla Sardegna");
  });

  it("i preferiti ci sono anche rossi, con i due semafori; ospite: niente sezione", () => {
    const text = render({ favoriteIds: new Set([3]) });
    expect(text).toContain("I tuoi spot");
    expect(text).toContain("Beginner rosso");
    expect(text).toContain("non adatto a quell&#x27;ora");
    expect(render()).not.toContain("I tuoi spot");
  });
});
