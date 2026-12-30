import { describe, expect, it, vi } from "vitest";
import { retryingFetch } from "./retry";

vi.spyOn(console, "log").mockImplementation(() => {});

function setup(...answers: (Response | Error)[]) {
  const base = vi.fn(async () => {
    const a = answers.shift()!;
    if (a instanceof Error) throw a;
    return a;
  });
  const waits: number[] = [];
  const f = retryingFetch({ fetch: base as unknown as typeof fetch, sleep: async (ms) => void waits.push(ms) });
  return { f, base, waits };
}

describe("retryingFetch", () => {
  it("rete caduta e poi errore del server: riprova con attese crescenti e riesce", async () => {
    const { f, base, waits } = setup(new TypeError("fetch failed"), new Response("", { status: 503 }), new Response("ok"));
    expect(await (await f("https://x.it")).text()).toBe("ok");
    expect(base).toHaveBeenCalledTimes(3);
    expect(waits).toEqual([2_000, 8_000]);
  });

  it("errore definitivo (400, 409): nessun nuovo tentativo", async () => {
    for (const status of [400, 409]) {
      const { f, base } = setup(new Response("", { status }));
      expect((await f("https://x.it")).status).toBe(status);
      expect(base).toHaveBeenCalledTimes(1);
    }
  });

  it("finiti i tentativi l'errore risale, mai nascosto", async () => {
    const { f, base } = setup(...Array.from({ length: 4 }, () => new TypeError("fetch failed")));
    await expect(f("https://x.it")).rejects.toThrow("fetch failed");
    expect(base).toHaveBeenCalledTimes(4);
  });

  it("una richiesta annullata da chi l'ha fatta non si ripete", async () => {
    const { f, base } = setup(new Error("aborted"));
    await expect(f("https://x.it", { signal: AbortSignal.abort() })).rejects.toThrow();
    expect(base).toHaveBeenCalledTimes(1);
  });
});
