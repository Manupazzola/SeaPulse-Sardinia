import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { sortWebcams, type SpotWebcam } from "@/lib/home/useSpotWebcams";
import { SpotWebcamsButton, WebcamsView } from "./SpotWebcams";

const cam = (name: string, distanceKm: number, direct: boolean): SpotWebcam => ({
  name, owner: "Gestore Uno", url: `https://esempio.it/${name.toLowerCase()}`, distanceKm, direct, seaNote: "Onde a riva.",
});
const HONEST = "Non inquadra questo spot";
const button = (webcams: SpotWebcam[], loggedIn = true) =>
  renderToStaticMarkup(createElement(SpotWebcamsButton, { webcams, loggedIn, onOpen: () => {} }));
const list = (webcams: SpotWebcam[], loggedIn = true) =>
  renderToStaticMarkup(
    createElement(WebcamsView, { spotName: "Spot Prova", webcams, loggedIn, onLoginRequest: () => {}, onBack: () => {} }),
  );
const anchors = (html: string) => html.match(/<a [^>]*>/g) ?? [];

describe("Cam nelle vicinanze", () => {
  it("una cam diretta: proprietario, distanza ed etichetta prima di uscire", () => {
    const cams = [cam("Alfa", 0.3, true)];
    expect(button(cams)).toContain('aria-label="Cam nelle vicinanze"');
    const html = list(cams);
    expect(anchors(html)).toHaveLength(1);
    for (const text of ["https://esempio.it/alfa", "Webcam di Gestore Uno", "a 0,3 km", "sullo spot", "può contenere pubblicità", "si apre in una nuova scheda"])
      expect(html).toContain(text);
    expect(html).not.toContain(HONEST);
  });

  it("una cam vicina: etichetta e testo onesto", () => {
    const html = list([cam("Beta", 13.3, false)]);
    expect(anchors(html)).toHaveLength(1);
    expect(html).toContain("vicina, indicativa");
    expect(html).toContain(HONEST);
  });

  it("più cam: il pulsante apre l'elenco, in ordine di distanza", () => {
    const cams = sortWebcams([cam("Lontana", 9, false), cam("Pari", 2, false), cam("Diretta", 2, true), cam("Vicina", 0.4, false)]);
    const square = button(cams);
    expect(square).toContain("<button");
    expect(anchors(square)).toHaveLength(0);
    const html = list(cams);
    const order = ["Vicina", "Diretta", "Pari", "Lontana"].map((n) => html.indexOf(`>${n}<`));
    expect(order.every((at) => at > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html.split(HONEST)).toHaveLength(4);
    expect(html.split("Webcam di Gestore Uno")).toHaveLength(5);
  });

  it("nessuna cam: niente pulsante", () => {
    expect(button([])).toBe("");
    expect(button([], false)).toBe("");
  });

  it("solo link esterni sicuri: niente iframe, immagini o video di terzi", () => {
    const html = button([cam("Alfa", 1, true)]) + list([cam("Alfa", 1, true), cam("Beta", 2, false)]);
    for (const a of anchors(html)) expect(a).toMatch(/target="_blank" rel="noopener noreferrer"/);
    expect(html).not.toMatch(/<(iframe|img|video|source|object|embed)\b/);
  });

  it("ospite: il tasto si vede col lucchetto, il messaggio dice quante sono ma non quali", () => {
    const cams = [cam("Alfa", 1, true), cam("Beta", 2, false)];
    expect(button(cams, false)).toContain("disponibile con un account gratuito");
    const html = list(cams, false);
    expect(html).toContain("Abbiamo trovato 2 webcam");
    expect(html).toContain("Accedi gratis");
    expect(html).toContain("Non ora");
    expect(anchors(html)).toHaveLength(0);
    for (const hidden of ["Alfa", "Beta", "esempio.it", "Gestore Uno"]) expect(html).not.toContain(hidden);
    expect(list(cams.slice(0, 1), false)).toContain("Abbiamo trovato 1 webcam");
  });

  it("spot non pubblici: le regole del DB nascondono collegamento e cam", () => {
    const sql = readFileSync(join(__dirname, "../../../supabase/migrations/0034_webcams.sql"), "utf8");
    expect(sql).toMatch(/on spot_webcams for select\s+using \(exists \(\s+select 1 from spots s where s\.id = spot_id and s\.visibility = 'pubblico'/);
    expect(sql).toMatch(/on webcams for select\s+using \(exists \(select 1 from spot_webcams sw/);
    expect(sql.match(/create policy/g)).toHaveLength(2);
  });
});
