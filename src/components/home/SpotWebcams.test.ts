import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { sortWebcams, type SpotWebcam } from "@/lib/home/useSpotWebcams";
import { SpotWebcamsEntry, WebcamsView } from "./SpotWebcams";

const cam = (name: string, distanceKm: number, direct: boolean): SpotWebcam => ({
  name, owner: "Gestore Uno", url: `https://esempio.it/${name.toLowerCase()}`, distanceKm, direct, seaNote: "Onde a riva.",
});
const HONEST = "Non inquadra questo spot";
const entry = (webcams: SpotWebcam[]) => renderToStaticMarkup(createElement(SpotWebcamsEntry, { webcams, onOpenList: () => {} }));
const list = (webcams: SpotWebcam[]) =>
  renderToStaticMarkup(createElement(WebcamsView, { spotName: "Spot Prova", webcams, onBack: () => {} }));
const anchors = (html: string) => html.match(/<a [^>]*>/g) ?? [];

describe("Cam nelle vicinanze", () => {
  it("una cam diretta: il pulsante è il link, con proprietario ed etichetta", () => {
    const html = entry([cam("Alfa", 0.3, true)]);
    expect(anchors(html)).toHaveLength(1);
    expect(html).not.toContain("<button");
    for (const text of ["Cam nelle vicinanze", "https://esempio.it/alfa", "Webcam di Gestore Uno", "a 0,3 km", "sullo spot", "può contenere pubblicità", "si apre in una nuova scheda"])
      expect(html).toContain(text);
    expect(html).not.toContain(HONEST);
  });

  it("una cam vicina: link diretto e testo onesto", () => {
    const html = entry([cam("Beta", 13.3, false)]);
    expect(anchors(html)).toHaveLength(1);
    expect(html).toContain("vicina, indicativa");
    expect(html).toContain(HONEST);
  });

  it("più cam: il pulsante apre l'elenco, in ordine di distanza", () => {
    const cams = sortWebcams([cam("Lontana", 9, false), cam("Pari", 2, false), cam("Diretta", 2, true), cam("Vicina", 0.4, false)]);
    const button = entry(cams);
    expect(button).toContain("<button");
    expect(anchors(button)).toHaveLength(0);
    const html = list(cams);
    const order = ["Vicina", "Diretta", "Pari", "Lontana"].map((n) => html.indexOf(`>${n}<`));
    expect(order.every((at) => at > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html.split(HONEST)).toHaveLength(4);
    expect(html.split("Webcam di Gestore Uno")).toHaveLength(5);
  });

  it("nessuna cam: niente pulsante", () => {
    expect(entry([])).toBe("");
  });

  it("solo link esterni sicuri: niente iframe, immagini o video di terzi", () => {
    const html = entry([cam("Alfa", 1, true)]) + list([cam("Alfa", 1, true), cam("Beta", 2, false)]);
    for (const a of anchors(html)) expect(a).toMatch(/target="_blank" rel="noopener noreferrer"/);
    expect(html).not.toMatch(/<(iframe|img|video|source|object|embed)\b/);
  });

  it("aperto a tutti: nella scheda non è dietro un lucchetto né dietro il login", () => {
    const source = readFileSync(join(__dirname, "SpotSheet.tsx"), "utf8");
    expect(source).toContain("<SpotWebcamsEntry webcams={webcams}");
    for (const [locked] of source.matchAll(/<SoftLock\b[\s\S]*?<\/SoftLock>/g)) expect(locked).not.toContain("Webcam");
  });

  it("spot non pubblici: le regole del DB nascondono collegamento e cam", () => {
    const sql = readFileSync(join(__dirname, "../../../supabase/migrations/0034_webcams.sql"), "utf8");
    expect(sql).toMatch(/on spot_webcams for select\s+using \(exists \(\s+select 1 from spots s where s\.id = spot_id and s\.visibility = 'pubblico'/);
    expect(sql).toMatch(/on webcams for select\s+using \(exists \(select 1 from spot_webcams sw/);
    expect(sql.match(/create policy/g)).toHaveLength(2);
  });
});
