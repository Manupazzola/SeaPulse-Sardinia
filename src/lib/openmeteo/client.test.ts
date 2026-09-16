import { afterEach, describe, expect, it, vi } from "vitest";
import { openMeteoGet, readHourlySeries, readTimeSeries } from "./client";

function fakeResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("openMeteoGet", () => {
  it("ritorna il JSON su risposta ok", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse(200, { hello: "world" })));
    const result = await openMeteoGet("https://example.com/api", { a: 1, b: "x" });
    expect(result).toEqual({ hello: "world" });
  });

  it("passa i parametri come query string", async () => {
    const fetchMock = vi.fn().mockResolvedValue(fakeResponse(200, {}));
    vi.stubGlobal("fetch", fetchMock);
    await openMeteoGet("https://example.com/api", { latitude: 40.8, hourly: "a,b" });
    const calledUrl = fetchMock.mock.calls[0][0] as URL;
    expect(calledUrl.searchParams.get("latitude")).toBe("40.8");
    expect(calledUrl.searchParams.get("hourly")).toBe("a,b");
  });

  it("lancia un errore descrittivo su risposta non-ok", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse(500, "server error")));
    await expect(openMeteoGet("https://example.com/api", {})).rejects.toThrow(/500/);
  });
});

describe("readTimeSeries", () => {
  it("legge hourly.time se è un array di stringhe", () => {
    expect(readTimeSeries({ time: ["2026-01-01T00:00", "2026-01-01T01:00"] })).toEqual([
      "2026-01-01T00:00",
      "2026-01-01T01:00",
    ]);
  });

  it("lancia un errore se time manca o non è valido", () => {
    expect(() => readTimeSeries({})).toThrow();
    expect(() => readTimeSeries({ time: [1, 2] })).toThrow();
  });
});

describe("readHourlySeries", () => {
  it("legge una serie numerica preservando i null (buchi di dato)", () => {
    expect(readHourlySeries({ swell: [1, null, 3] }, "swell", 3)).toEqual([1, null, 3]);
  });

  it("lancia un errore se il campo manca", () => {
    expect(() => readHourlySeries({}, "swell", 3)).toThrow();
  });

  it("lancia un errore se la lunghezza non combacia con hourly.time", () => {
    expect(() => readHourlySeries({ swell: [1, 2] }, "swell", 3)).toThrow();
  });
});
