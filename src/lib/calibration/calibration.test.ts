import { describe, expect, it } from "vitest";
import {
  MAX_HOURS_BACK,
  WAVE_OVER_MAX,
  WAVE_STEPS_M,
  bandForPeriod,
  compareColors,
  formatWave,
  missingFields,
  nearestSpot,
  entryDayOptions,
  entryTime,
  parsePending,
  pendingHoursLeft,
  periodFromCrests,
  serializePending,
  toClockValue,
  toInsert,
  type CalibrationDraft,
} from "./calibration";

const NOW = new Date("2026-11-02T10:00:00Z");

const full: CalibrationDraft = {
  spotId: 3,
  observedAt: new Date("2026-11-02T09:40:00Z"),
  wave: 1.25,
  period: "medio",
  periodS: null,
  wind: "10-15",
  windRelative: "cross_on",
  seaQuality: "mosso",
  colorBeginner: "rosso",
  colorSurfer: "giallo",
  note: "  serie lunghe  ",
};

describe("scale", () => {
  it("onda da 0 a 3 a passi di 0,25", () => {
    expect(WAVE_STEPS_M).toHaveLength(13);
    expect(WAVE_STEPS_M[0]).toBe(0);
    expect(WAVE_STEPS_M[12]).toBe(3);
    expect(WAVE_STEPS_M[5]).toBe(1.25);
  });
});

describe("missingFields", () => {
  it("bozza completa: niente da segnalare", () => {
    expect(missingFields(full, NOW)).toEqual([]);
  });
  it("obbligatori: spot, onda, vento, due colori", () => {
    const empty = { ...full, spotId: null, wave: null, wind: null, colorBeginner: null, colorSurfer: null };
    expect(missingFields(empty, NOW)).toEqual(["spot", "onda", "vento", "colore Beginner", "colore Surfer"]);
  });
  it("facoltativi: periodo, direzione, qualità, nota", () => {
    const light = { ...full, period: null, windRelative: null, seaQuality: null, note: "" };
    expect(missingFields(light, NOW)).toEqual([]);
  });
  it("ora nel futuro (oltre 5 minuti) o oltre 48 h: no", () => {
    expect(missingFields({ ...full, observedAt: new Date("2026-11-02T10:04:00Z") }, NOW)).toEqual([]);
    expect(missingFields({ ...full, observedAt: new Date("2026-11-02T10:10:00Z") }, NOW)).toEqual(["ora (nel futuro)"]);
    expect(missingFields({ ...full, observedAt: new Date("2026-10-31T09:00:00Z") }, NOW)).toEqual([
      "ora (più di 48 h fa)",
    ]);
    expect(missingFields({ ...full, observedAt: new Date("invalid") }, NOW)).toEqual(["ora (nel futuro)"]);
  });
  it("onda 0 è un valore, non un campo vuoto", () => {
    expect(missingFields({ ...full, wave: 0 }, NOW)).toEqual([]);
  });
});

describe("toInsert", () => {
  it("riga completa, nota ripulita, ora in UTC", () => {
    expect(toInsert(full, NOW)).toEqual({
      spot_id: 3,
      observed_at: "2026-11-02T09:40:00.000Z",
      wave_m: 1.25,
      wave_over_max: false,
      period_band: "medio",
      period_s: null,
      wind_band: "10-15",
      wind_relative: "cross_on",
      sea_quality: "mosso",
      my_color_beginner: "rosso",
      my_color_surfer: "giallo",
      note: "serie lunghe",
    });
  });
  it("3+ ⇒ 3 m con wave_over_max", () => {
    const row = toInsert({ ...full, wave: WAVE_OVER_MAX }, NOW)!;
    expect(row.wave_m).toBe(3);
    expect(row.wave_over_max).toBe(true);
  });
  it("nota vuota ⇒ null; bozza incompleta ⇒ null", () => {
    expect(toInsert({ ...full, note: "   " }, NOW)!.note).toBeNull();
    expect(toInsert({ ...full, colorSurfer: null }, NOW)).toBeNull();
  });
});

describe("cronometro delle creste", () => {
  it("11 creste in 80 s ⇒ 8 s (divide per gli intervalli, non per le creste)", () => {
    const crests = Array.from({ length: 11 }, (_, i) => 1000 + i * 8000);
    expect(periodFromCrests(crests)).toBe(8);
  });
  it("media su intervalli irregolari, un decimale", () => {
    expect(periodFromCrests([0, 6000, 13500, 19900])).toBe(6.6);
  });
  it("meno di due creste o valori assurdi ⇒ null", () => {
    expect(periodFromCrests([])).toBeNull();
    expect(periodFromCrests([500])).toBeNull();
    expect(periodFromCrests([0, 800])).toBeNull(); // doppio tocco
    expect(periodFromCrests([0, 40_000])).toBeNull(); // cresta persa
  });
  it("fasce: corto < 7, medio 7–10, lungo > 10", () => {
    expect(bandForPeriod(6.9)).toBe("corto");
    expect(bandForPeriod(7)).toBe("medio");
    expect(bandForPeriod(10)).toBe("medio");
    expect(bandForPeriod(10.1)).toBe("lungo");
  });
  it("periodo misurato: la fascia la decide il cronometro", () => {
    const row = toInsert({ ...full, period: "corto", periodS: 11.2 }, NOW)!;
    expect(row.period_s).toBe(11.2);
    expect(row.period_band).toBe("lungo");
  });
});

describe("formatWave", () => {
  it("virgola italiana, 3+, mancante", () => {
    expect(formatWave(0.75, false)).toBe("0,75 m");
    expect(formatWave(1, false)).toBe("1 m");
    expect(formatWave(3, true)).toBe("3+ m");
    expect(formatWave(null, false)).toBe("—");
  });
});

describe("nearestSpot", () => {
  const spots = [
    { id: 1, lat: 40.85, lng: 8.4 }, // nord
    { id: 2, lat: 39.2, lng: 9.15 }, // Cagliari
  ];
  it("sceglie il più vicino e dà la distanza", () => {
    const r = nearestSpot(spots, { lat: 39.21, lng: 9.15 })!;
    expect(r.spot.id).toBe(2);
    expect(r.km).toBeGreaterThan(1);
    expect(r.km).toBeLessThan(1.2);
  });
  it("lista vuota ⇒ null", () => {
    expect(nearestSpot([], { lat: 39, lng: 9 })).toBeNull();
  });
});

describe("compareColors", () => {
  it("uguale, più o meno prudente, modello mancante", () => {
    expect(compareColors("giallo", "giallo")).toBe("uguale");
    expect(compareColors("verde", "rosso")).toBe("modello_piu_prudente");
    expect(compareColors("rosso", "giallo")).toBe("modello_meno_prudente");
    expect(compareColors("verde", null)).toBe("manca_modello");
  });
});

describe("ingresso segnato (da completare dopo)", () => {
  const p = { spotId: 7, observedAt: new Date("2026-11-02T09:30:00Z") };

  it("fa andata e ritorno dalla memoria locale", () => {
    expect(parsePending(serializePending(p))).toEqual(p);
  });

  it("scarta valori assenti o rovinati", () => {
    expect(parsePending(null)).toBeNull();
    expect(parsePending("")).toBeNull();
    expect(parsePending("{non json")).toBeNull();
    expect(parsePending("null")).toBeNull();
    expect(parsePending(JSON.stringify({ spotId: "7", observedAt: "2026-11-02T09:30:00Z" }))).toBeNull();
    expect(parsePending(JSON.stringify({ spotId: 7.5, observedAt: "2026-11-02T09:30:00Z" }))).toBeNull();
    expect(parsePending(JSON.stringify({ spotId: 7, observedAt: "ieri" }))).toBeNull();
  });

  it("conta le ore rimaste fino al limite del modulo", () => {
    expect(pendingHoursLeft(p, new Date("2026-11-02T10:00:00Z"))).toBe(MAX_HOURS_BACK);
    expect(pendingHoursLeft(p, new Date("2026-11-04T08:45:00Z"))).toBe(1);
    expect(pendingHoursLeft(p, new Date("2026-11-04T09:30:00Z"))).toBe(0);
    expect(pendingHoursLeft(p, new Date("2026-11-05T09:30:00Z"))).toBe(0);
  });
});

describe("Sono entrato alle…", () => {
  const now = new Date(2026, 10, 5, 16, 0); // ora locale del telefono, 5/11 alle 16:00

  it("legge l'ora del giorno scelto", () => {
    expect(entryTime(0, "08:30", now)).toEqual({ ok: true, at: new Date(2026, 10, 5, 8, 30) });
    expect(entryTime(1, "08:00", now)).toEqual({ ok: true, at: new Date(2026, 10, 4, 8, 0) });
    expect(entryTime(2, "18:00", now)).toEqual({ ok: true, at: new Date(2026, 10, 3, 18, 0) });
    expect(toClockValue(new Date(2026, 10, 5, 8, 5))).toBe("08:05");
  });

  it("oggi più tardi di adesso è nel futuro (tolleranza 5 minuti), niente spostamento a ieri", () => {
    expect(entryTime(0, "16:04", now)).toEqual({ ok: true, at: new Date(2026, 10, 5, 16, 4) });
    expect(entryTime(0, "18:00", now)).toEqual({ ok: false, reason: "futuro" });
  });

  it("oltre 48 ore è troppo vecchio", () => {
    expect(entryTime(2, "16:00", now)).toEqual({ ok: true, at: new Date(2026, 10, 3, 16, 0) });
    expect(entryTime(2, "15:59", now)).toEqual({ ok: false, reason: "troppo_vecchio" });
  });

  it("scarta orari illeggibili", () => {
    expect(entryTime(0, "", now)).toEqual({ ok: false, reason: "illeggibile" });
    expect(entryTime(0, "8:30", now)).toEqual({ ok: false, reason: "illeggibile" });
    expect(entryTime(0, "25:00", now)).toEqual({ ok: false, reason: "illeggibile" });
  });

  it("propone solo i giorni ancora dentro le 48 ore", () => {
    expect(entryDayOptions(now).map((o) => o.label)).toEqual(["Oggi", "Ieri", "L'altro ieri"]);
    // alle 23:59:30 dell'altro ieri resta solo mezzo minuto, già oltre le 48 h
    expect(entryDayOptions(new Date(2026, 10, 5, 23, 59, 30)).map((o) => o.day)).toEqual([0, 1]);
  });
});
