import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { BestWindowSummary } from "@/lib/home/bestWindowSummary";
import type { BestWindowState } from "@/lib/home/useBestWindow";
import { BestWindowCard } from "./BestWindowCard";

const win = (startHourOffset: number): BestWindowSummary => ({
  startHourOffset,
  endHourOffset: startHourOffset + 3,
  durationMinutes: 180,
  sampleHourOffsets: [],
  daylight: "full",
  trend: null,
  sunriseMs: null,
  sunsetMs: null,
  lightFromMs: null,
  lightUntilMs: null,
});
const render = (principiante: BestWindowSummary[], praticante: BestWindowSummary[], loggedIn: boolean) => {
  const state: BestWindowState = { loading: false, error: null, windows: { principiante, praticante } };
  return renderToStaticMarkup(createElement(BestWindowCard, { state, loggedIn, onLoginRequest: () => {} }));
};

describe("Finestre migliori", () => {
  it("ospite: numero vero senza doppioni, mai giorni, orari o durate", () => {
    const html = render([win(5)], [win(5), win(30), win(60)], false);
    expect(html).toContain("ci sono 3 finestre buone. Accedi e scopri il momento migliore per surfare.");
    expect(render([], [win(5)], false)).toContain("1 finestra buona, solo per Surfer.");
    expect(html).toContain("Accedi gratis");
    expect(html).not.toContain("→");
    expect(html).not.toContain("3 h");
  });

  it("registrato: l'elenco, senza lucchetto", () => {
    const html = render([win(5)], [win(5), win(30)], true);
    expect(html.split("→")).toHaveLength(4);
    expect(html).not.toContain("Accedi gratis");
  });

  it("nessuna finestra: lo si dice a tutti, senza chiedere l'accesso", () => {
    const html = render([], [], false);
    expect(html).toContain("Nessuna finestra adatta");
    expect(html).not.toContain("Accedi gratis");
  });
});
