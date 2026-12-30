import { describe, expect, it, vi } from "vitest";
import { wake } from "./index.js";

const env = { REPO: "io/repo", GITHUB_TOKEN: "x" };
const run = (...statuses: (number | Error)[]) => {
  const send = vi.fn(async () => {
    const s = statuses.shift()!;
    if (s instanceof Error) throw s;
    return new Response(null, { status: s });
  });
  return { send, done: wake(env, { fetch: send as unknown as typeof fetch, sleep: async () => {} }) };
};

describe("sveglia della pipeline", () => {
  it("chiede un giro solo se serve, sul ramo di produzione", async () => {
    const { send, done } = run(204);
    await done;
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/repos/io/repo/actions/workflows/forecast-pipeline.yml/dispatches");
    expect(JSON.parse(init.body as string)).toEqual({ ref: "main", inputs: { target: "prod", only_if_needed: "true" } });
  });

  it("GitHub non risponde: riprova", async () => {
    const { send, done } = run(new Error("rete"), 502, 204);
    await done;
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("token scaduto: errore subito, visibile nei log del Worker", async () => {
    const { send, done } = run(401);
    await expect(done).rejects.toThrow("HTTP 401");
    expect(send).toHaveBeenCalledTimes(1);
  });
});
