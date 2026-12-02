import { describe, expect, it } from "vitest";
import type { RiskColor } from "@/lib/supabase/enums";
import { hoursBySpot, planAlerts, type RiskRow, type SentRow } from "./plan";

const NOW = Date.parse("2026-12-04T08:15:00Z");
const at = (iso: string) => Date.parse(`${iso}:00:00Z`);
const SPOTS = [
  { id: 1, name: "La Cinta", slug: "la-cinta", lat: 40.8, lng: 9.67 },
  { id: 2, name: "Poetto", slug: "poetto", lat: 39.2, lng: 9.17 },
];
/** Righe di entrambi i livelli per le ore [from, to) con lo stesso colore. */
function rows(spotId: number, from: string, to: string, color: RiskColor, missing = false): RiskRow[] {
  const out: RiskRow[] = [];
  for (let h = at(from); h < at(to); h += 3_600_000) {
    for (const level_code of ["principiante", "praticante"]) {
      out.push({ spot_id: spotId, level_code, forecast_time: new Date(h).toISOString(), color, is_missing: missing });
    }
  }
  return out;
}
const RED_DAY = [...rows(1, "2026-12-04T08", "2026-12-07T08", "rosso"), ...rows(2, "2026-12-04T08", "2026-12-07T08", "rosso")];
const withGreen = (spotId: number, from: string, to: string) => [
  ...RED_DAY.filter((r) => !(r.spot_id === spotId && Date.parse(r.forecast_time) >= at(from) && Date.parse(r.forecast_time) < at(to))),
  ...rows(spotId, from, to, "verde"),
];

describe("hoursBySpot", () => {
  it("ora mancante = null per quel livello, e non è un'ora 'nota'", () => {
    const data = hoursBySpot([
      ...rows(1, "2026-12-05T09", "2026-12-05T10", "verde"),
      { spot_id: 1, level_code: "principiante", forecast_time: "2026-12-05T10:00:00+00:00", color: "verde", is_missing: true },
      { spot_id: 1, level_code: "praticante", forecast_time: "2026-12-05T10:00:00+00:00", color: "verde", is_missing: false },
      { spot_id: 1, level_code: "esperto", forecast_time: "2026-12-05T11:00:00+00:00", color: "verde", is_missing: false },
    ]);
    const spot = data.get(1)!;
    expect(spot.hours).toHaveLength(2);
    expect(spot.hours.find((h) => h.timeMs === at("2026-12-05T10"))!.colors).toEqual({ principiante: null, praticante: "verde" });
    expect([...spot.known]).toEqual([at("2026-12-05T09")]);
  });
});

describe("planAlerts", () => {
  const base = {
    favorites: [
      { userId: "a", spotId: 1 },
      { userId: "a", spotId: 2 },
      { userId: "b", spotId: 1 },
    ],
    spots: SPOTS,
    sent: [] as SentRow[],
    nowMs: NOW,
  };

  it("avvisa solo chi ha un dispositivo iscritto, una notifica per spot", () => {
    const tasks = planAlerts({ ...base, subscribedUsers: new Set(["a"]), risk: withGreen(1, "2026-12-05T09", "2026-12-05T12") });
    expect(tasks.map((t) => [t.userId, t.spotId])).toEqual([["a", 1]]);
    expect(tasks[0].payload).toMatchObject({ title: "La Cinta: finestra verde", url: "/?spot=la-cinta", tag: "spot-1" });
    expect(tasks[0].diff.inserts).toHaveLength(1);
  });

  it("tutto rosso: niente da fare", () => {
    expect(planAlerts({ ...base, subscribedUsers: new Set(["a", "b"]), risk: RED_DAY })).toEqual([]);
  });

  it("già segnalata e uguale: niente da fare", () => {
    const sent: SentRow[] = [{ id: 9, userId: "a", spotId: 1, startMs: at("2026-12-05T09"), endMs: at("2026-12-05T12"), color: "verde" }];
    const tasks = planAlerts({ ...base, sent, subscribedUsers: new Set(["a"]), risk: withGreen(1, "2026-12-05T09", "2026-12-05T12") });
    expect(tasks).toEqual([]);
  });

  it("il registro di un altro utente non conta", () => {
    const sent: SentRow[] = [{ id: 9, userId: "a", spotId: 1, startMs: at("2026-12-05T09"), endMs: at("2026-12-05T12"), color: "verde" }];
    const tasks = planAlerts({ ...base, sent, subscribedUsers: new Set(["a", "b"]), risk: withGreen(1, "2026-12-05T09", "2026-12-05T12") });
    expect(tasks.map((t) => t.userId)).toEqual(["b"]);
  });

  it("spot senza dati in questo giro: nessun annullamento", () => {
    const sent: SentRow[] = [{ id: 9, userId: "a", spotId: 1, startMs: at("2026-12-05T09"), endMs: at("2026-12-05T12"), color: "verde" }];
    const risk = RED_DAY.filter((r) => r.spot_id !== 1);
    expect(planAlerts({ ...base, sent, subscribedUsers: new Set(["a"]), risk })).toEqual([]);
  });

  it("sparita con i dati: annullamento", () => {
    const sent: SentRow[] = [{ id: 9, userId: "a", spotId: 1, startMs: at("2026-12-05T09"), endMs: at("2026-12-05T12"), color: "verde" }];
    const [task] = planAlerts({ ...base, sent, subscribedUsers: new Set(["a"]), risk: RED_DAY });
    expect(task.payload?.title).toBe("La Cinta: finestra annullata");
    expect(task.diff.closes).toEqual([9]);
  });
});
