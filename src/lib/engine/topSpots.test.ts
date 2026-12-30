import { describe, expect, it } from "vitest";
import type { RiskColor } from "@/lib/supabase/enums";
import {
  bestMoment,
  dawnOutlook,
  outlookFrom,
  rankTopSpots,
  sunOfDay,
  type Drive,
  type HourRisk,
  type RankableSpot,
  type SpotHours,
} from "./topSpots";

const HOUR = 3_600_000;
const MINUTE = 60_000;
const at = (time: string) => Date.parse(`2026-12-30T${time}:00Z`);
// Sardegna, 30 dicembre: alba verso le 06:45 UTC, tramonto verso le 16:05 UTC.
const spot = (id: number, extra: Partial<RankableSpot> = {}): RankableSpot => ({ id, lat: 40.7, lng: 8.3, ...extra });
const { sunriseMs: RISE, sunsetMs: SET } = sunOfDay(40.7, 8.3, at("12:00"));

const V = "verde";
const G = "giallo";
const R = "rosso";
type C = RiskColor | null;

const hour = (beginner: C, surfer: C = beginner, score = 0.5): HourRisk => ({
  colors: { principiante: beginner, praticante: surfer },
  scores: { principiante: score, praticante: score },
  waveHeightM: 1.2,
});
/** 40 ore dello stesso colore da mezzanotte, con eccezioni per ora UTC del 30 (24+ = giorno dopo). */
const day = (base: HourRisk | null, exceptions: Record<number, HourRisk | null> = {}): SpotHours => {
  const map = new Map<number, HourRisk>();
  for (let h = 0; h < 48; h++) {
    const value = h in exceptions ? exceptions[h] : base;
    if (value) map.set(at("00:00") + h * HOUR, value);
  }
  return map;
};
const road = (minutes: number): Drive => ({ kind: "strada", minutes });
const near = (table: Record<number, number>) => (s: RankableSpot) => (s.id in table ? road(table[s.id]) : null);
const ids = (r: { top: { spotId: number }[] }) => r.top.map((o) => o.spotId);

describe("giudizio di uno spot", () => {
  it("tutti e due i semafori ci sono sempre, all'ora di arrivo e non di partenza", () => {
    const hours = day(hour(R, R), { 13: hour(G, V) });
    const o = outlookFrom(spot(1), hours, "praticante", at("12:30"), road(45));
    expect(o.arrivalMs).toBe(at("13:15"));
    expect(o.hour?.colors).toEqual({ principiante: G, praticante: V });
  });

  it("la finestra utile è tagliata dal tramonto", () => {
    const o = outlookFrom(spot(1), day(hour(V)), "principiante", at("14:00"), road(30));
    expect(o.goodUntilMs).toBe(SET);
    expect(o.usefulMinutes).toBe(Math.floor((SET - at("14:30")) / MINUTE));
    expect(o.lightMinutes).toBe(o.usefulMinutes);
  });

  it("…o dalla fine delle condizioni, se viene prima", () => {
    const o = outlookFrom(spot(1), day(hour(V), { 14: hour(R) }), "principiante", at("12:00"), road(30));
    expect(o.goodUntilMs).toBe(at("14:00"));
    expect(o.usefulMinutes).toBe(90);
  });

  it("verde che diventa giallo: 'buono' finisce col verde, ma il giallo vale metà", () => {
    const o = outlookFrom(spot(1), day(hour(R), { 10: hour(V), 11: hour(G) }), "principiante", at("10:00"), road(0));
    expect([o.goodUntilMs, o.thenYellow, o.usefulMinutes, o.score]).toEqual([at("11:00"), true, 120, 90]);
  });

  it("un'ora senza dati interrompe, e all'arrivo non diventa mai un colore", () => {
    const o = outlookFrom(spot(1), day(hour(V), { 11: null }), "principiante", at("10:00"), null);
    expect(o.goodUntilMs).toBe(at("11:00"));
    const missing = outlookFrom(spot(1), day(null), "principiante", at("10:00"), null);
    expect([missing.hour, missing.goodUntilMs, missing.usefulMinutes]).toEqual([null, null, 0]);
  });
});

describe("classifica con la posizione", () => {
  const rank = (hours: Map<number, SpotHours>, drives: Record<number, number>, depart: string, options = {}) =>
    rankTopSpots([...hours.keys()].map((id) => spot(id)), hours, {
      level: "principiante",
      departMs: at(depart),
      driveOf: near(drives),
      maxDriveMinutes: null,
      ...options,
    });

  it("un giallo vicino con luce davanti batte un verde lontano dove si arriva quasi al buio", () => {
    const r = rank(new Map([[1, day(hour(G))], [2, day(hour(V))]]), { 1: 20, 2: 100 }, "13:00");
    // giallo: 0,5 × 165 min − 0,5 × 20; verde: 85 min − 0,5 × 100
    expect(ids(r)).toEqual([1, 2]);
    expect(r.top[0].score).toBeGreaterThan(65);
    expect(r.top[1].score).toBeLessThan(45);
  });

  it("con tempo per tutti vince il verde, anche se più lontano", () => {
    expect(ids(rank(new Map([[1, day(hour(G))], [2, day(hour(V))]]), { 1: 20, 2: 60 }, "09:00"))).toEqual([2, 1]);
  });

  it("chi arriva dopo il tramonto, o con meno di un'ora utile, resta fuori", () => {
    const hours = new Map([1, 2, 3].map((id) => [id, day(hour(V))]));
    const r = rank(hours, { 1: 30, 2: 90, 3: 150 }, "14:00");
    expect(r.mode).toBe("adesso");
    expect(ids(r)).toEqual([1]);
  });

  it("mai un rosso per il livello scelto, anche se verde per l'altro", () => {
    const hours = new Map([[1, day(hour(R, V))], [2, day(hour(G, R))]]);
    expect(ids(rank(hours, { 1: 10, 2: 10 }, "10:00"))).toEqual([2]);
    expect(ids(rank(hours, { 1: 10, 2: 10 }, "10:00", { level: "praticante" }))).toEqual([1]);
    const none = rank(new Map([[1, day(hour(R, V))]]), { 1: 10 }, "10:00");
    expect([none.mode, none.top, none.moreFarther]).toEqual(["adesso", [], false]);
  });

  it("filtro di guida: fuori i lontani, e lo dice se più lontano c'è di meglio", () => {
    const hours = new Map([[1, day(hour(R))], [2, day(hour(V))]]);
    const r = rank(hours, { 1: 20, 2: 70 }, "10:00", { maxDriveMinutes: 60 });
    expect([ids(r), r.moreFarther]).toEqual([[], true]);
    expect(ids(rank(hours, { 1: 20, 2: 70 }, "10:00", { maxDriveMinutes: 120 }))).toEqual([2]);
  });

  it("nessuno spot nel filtro: di giorno non diventa un piano per l'alba", () => {
    const r = rank(new Map([[1, day(hour(V))]]), { 1: 90 }, "10:00", { maxDriveMinutes: 30 });
    expect([r.mode, r.moreFarther]).toEqual(["adesso", true]);
  });

  it("senza strada (traghetto) lo spot non entra", () => {
    expect(ids(rank(new Map([[1, day(hour(V))], [2, day(hour(V))]]), { 1: 10 }, "10:00"))).toEqual([1]);
  });

  it("archiviati e nascosti mai, in nessuna modalità", () => {
    const spots = [spot(1, { archived: true }), spot(2, { visibility: "nascosto" }), spot(3, { visibility: "pubblico" })];
    const hours = new Map(spots.map((s) => [s.id, day(hour(V))]));
    for (const depart of ["10:00", "20:00"])
      for (const driveOf of [null, near({ 1: 5, 2: 5, 3: 50 })])
        for (const level of ["principiante", "praticante"] as const) {
          const r = rankTopSpots(spots, hours, { level, departMs: at(depart), driveOf, maxDriveMinutes: null });
          expect(ids(r)).toEqual([3]);
        }
  });
});

describe("classifica dell'isola, senza posizione", () => {
  it("prima i verdi, poi chi resta buono più a lungo, poi il punteggio; massimo 3, niente guida", () => {
    const hours = new Map<number, SpotHours>([
      [1, day(hour(G))],
      [2, day(hour(R), { 10: hour(V), 11: hour(V) })],
      [3, day(hour(V, V, 0.4))],
      [4, day(hour(V, V, 0.1))],
      [5, day(hour(R))],
    ]);
    const r = rankTopSpots([1, 2, 3, 4, 5].map((id) => spot(id)), hours, {
      level: "principiante",
      departMs: at("10:00"),
      driveOf: null,
      maxDriveMinutes: null,
    });
    expect(ids(r)).toEqual([4, 3, 2]);
    expect(r.top[0].drive).toBeNull();
    expect(r.top[0].arrivalMs).toBe(at("10:00"));
  });
});

describe("piano per l'alba", () => {
  const rank = (depart: string, hours = day(hour(V)), minutes = 40) =>
    rankTopSpots([spot(1)], new Map([[1, hours]]), {
      level: "principiante",
      departMs: at(depart),
      driveOf: near({ 1: minutes }),
      maxDriveMinutes: 60,
    });

  it("di notte: domani all'alba, con la partenza a ritroso (guida + margine, ai 5 minuti)", () => {
    const r = rank("20:00");
    const rise = sunOfDay(40.7, 8.3, at("12:00") + 24 * HOUR).sunriseMs;
    expect(r.mode).toBe("alba");
    expect(r.top[0].arrivalMs).toBe(rise);
    // 40 di guida + 15 + 4 = 59 minuti prima, arrotondati indietro
    const early = (rise - r.top[0].departMs) / MINUTE;
    expect(early).toBeGreaterThanOrEqual(59);
    expect(early).toBeLessThan(64);
    expect(r.top[0].departMs % (5 * MINUTE)).toBe(0);
  });

  it("dopo mezzanotte è l'alba dello stesso giorno", () => {
    expect(rank("02:00").top[0].arrivalMs).toBe(RISE);
  });

  it("di pomeriggio, se non si arriva con luce utile", () => {
    expect(rank("15:00").mode).toBe("alba");
  });

  it("troppo tardi per l'alba: si parte subito e si comincia all'arrivo", () => {
    const o = dawnOutlook(spot(1), day(hour(V)), "principiante", RISE - 30 * MINUTE, road(29));
    expect(o.departMs).toBe(RISE - 30 * MINUTE);
    expect(o.arrivalMs).toBe(RISE);
  });

  it("mai un rosso nemmeno all'alba", () => {
    expect(rank("20:00", day(hour(R))).top).toEqual([]);
  });
});

describe("momento migliore", () => {
  it("il tratto verde di luce più lungo, mai di notte", () => {
    const hours = day(hour(G), { 2: hour(V), 3: hour(V), 4: hour(V), 32: hour(V), 33: hour(V) });
    const best = bestMoment(spot(1), hours, "principiante", at("10:00"), at("10:00") + 24 * HOUR);
    expect(best).toEqual({ startMs: at("00:00") + 32 * HOUR, endMs: at("00:00") + 34 * HOUR, color: V, atArrival: false });
  });

  it("senza verde il giallo; senza niente di adatto null", () => {
    expect(bestMoment(spot(1), day(hour(G)), "principiante", at("10:20"), at("15:00"))).toMatchObject({ color: G, atArrival: true });
    expect(bestMoment(spot(1), day(hour(R)), "principiante", at("10:00"), at("15:00"))).toBeNull();
  });
});
