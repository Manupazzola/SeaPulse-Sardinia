import { beforeEach, describe, expect, it, vi } from "vitest";
import { cachedGrid, clearGridCache } from "./gridCache";

const HOUR = 3_600_000;

describe("cachedGrid", () => {
  beforeEach(() => clearGridCache());

  it("entro il ttl non riscarica", async () => {
    let t = 0;
    const load = vi.fn().mockResolvedValue("griglia");
    await cachedGrid("k", HOUR, 6 * HOUR, load, () => t);
    t = HOUR - 1;
    const r = await cachedGrid("k", HOUR, 6 * HOUR, load, () => t);
    expect(load).toHaveBeenCalledTimes(1);
    expect(r).toEqual({ value: "griglia", ageMs: HOUR - 1 });
  });

  it("scaduto il ttl riscarica", async () => {
    let t = 0;
    const load = vi.fn().mockResolvedValueOnce("vecchia").mockResolvedValueOnce("nuova");
    await cachedGrid("k", HOUR, 6 * HOUR, load, () => t);
    t = HOUR;
    expect((await cachedGrid("k", HOUR, 6 * HOUR, load, () => t)).value).toBe("nuova");
  });

  it("più richieste insieme = un solo download", async () => {
    const load = vi.fn().mockResolvedValue("griglia");
    await Promise.all([1, 2, 3].map(() => cachedGrid("k", HOUR, 6 * HOUR, load)));
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("se Open-Meteo fallisce serve l'ultima buona, ma non oltre maxStale", async () => {
    let t = 0;
    const load = vi.fn().mockResolvedValueOnce("buona").mockRejectedValue(new Error("Open-Meteo 429"));
    await cachedGrid("k", HOUR, 6 * HOUR, load, () => t);
    t = 2 * HOUR;
    expect((await cachedGrid("k", HOUR, 6 * HOUR, load, () => t)).value).toBe("buona");
    t = 7 * HOUR;
    await expect(cachedGrid("k", HOUR, 6 * HOUR, load, () => t)).rejects.toThrow("429");
  });

  it("a giorno nuovo (chiave nuova) riscarica, ma se fallisce serve la griglia del giorno prima", async () => {
    let t = 0;
    const load = vi.fn().mockResolvedValueOnce("ieri").mockRejectedValueOnce(new Error("Open-Meteo 429"));
    await cachedGrid("weather:2026-09-26", 3 * HOUR, 12 * HOUR, load, () => t, "weather");
    t = HOUR;
    const r = await cachedGrid("weather:2026-09-27", 3 * HOUR, 12 * HOUR, load, () => t, "weather");
    expect(load).toHaveBeenCalledTimes(2);
    expect(r.value).toBe("ieri");
  });
});
