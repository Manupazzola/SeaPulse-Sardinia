import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { buildPublicClient, fetchWithTimeout } from "./publicClient";

const URL = "https://test.supabase.co";
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
const never = () => new Promise<Response>(() => {});
const path = (input: RequestInfo | URL) => String(input instanceof Request ? input.url : input).replace(URL, "");

/** Sessione di un utente col token scaduto da un'ora, come su un telefono riaperto il giorno dopo. */
function expiredSession() {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const expired = Math.floor(Date.now() / 1000) - 3600;
  return {
    access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "u1", exp: expired, role: "authenticated" })}.x`,
    refresh_token: "r1",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: expired,
    user: { id: "u1", aud: "authenticated", email: "x@example.com", app_metadata: {}, user_metadata: {}, created_at: "" },
  };
}

const within = <T>(promise: PromiseLike<T>, ms: number) =>
  Promise.race([Promise.resolve(promise).then(() => "risposta" as const), new Promise<"appesa">((r) => setTimeout(() => r("appesa"), ms))]);

describe("bug \"Carico la mappa…\": dati pubblici e sessione dell'account", () => {
  // rete "zombie" solo per il rinnovo del token: non risponde mai; il resto risponde subito
  const calls: string[] = [];
  const zombieAuthFetch: typeof fetch = (input) => {
    calls.push(path(input));
    return path(input).includes("/auth/v1/token") ? never() : Promise.resolve(json([]));
  };

  it("il client con l'account resta appeso se il rinnovo del token non risponde (la causa)", async () => {
    calls.length = 0;
    const store = new Map([["sb-test-auth-token", JSON.stringify(expiredSession())]]);
    const withAccount = createClient(URL, "anon", {
      global: { fetch: zombieAuthFetch },
      auth: {
        storageKey: "sb-test-auth-token",
        storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) },
      },
    });
    expect(await within(withAccount.from("spots").select("id"), 1500)).toBe("appesa");
    // la lettura degli spot non è nemmeno partita: aspetta il rinnovo
    expect(calls.some((c) => c.startsWith("/rest/v1/spots"))).toBe(false);
    void withAccount.auth.stopAutoRefresh();
  });

  it("il client pubblico legge gli spot senza aspettare l'account (la correzione)", async () => {
    calls.length = 0;
    const res = await buildPublicClient(URL, "anon", zombieAuthFetch).from("spots").select("id");
    expect(res.error).toBeNull();
    expect(calls).toEqual(["/rest/v1/spots?select=id"]);
  });
});

describe("fetchWithTimeout", () => {
  it("una richiesta che non risponde finisce con TimeoutError, non resta appesa", async () => {
    const wrapped = fetchWithTimeout((_input, init) => {
      // come il fetch vero: all'abort rifiuta con AbortError
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
    }, 30);
    await expect(wrapped(`${URL}/x`)).rejects.toMatchObject({ name: "TimeoutError" });
  });

  it("una risposta in tempo passa invariata", async () => {
    const res = await fetchWithTimeout(() => Promise.resolve(json({ ok: true })), 1000)(`${URL}/x`);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("un errore di rete normale resta com'è", async () => {
    const wrapped = fetchWithTimeout(() => Promise.reject(new TypeError("Failed to fetch")), 1000);
    await expect(wrapped(`${URL}/x`)).rejects.toMatchObject({ name: "TypeError" });
  });

  it("l'annullamento chiesto da chi chiama resta un AbortError", async () => {
    const outer = new AbortController();
    const wrapped = fetchWithTimeout((_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
    }, 1000);
    const pending = wrapped(`${URL}/x`, { signal: outer.signal });
    outer.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });

  it("il client pubblico trasforma una rete appesa in un errore (dopo i tentativi), mai in un'attesa infinita", async () => {
    let attempts = 0;
    const deadFetch: typeof fetch = (_input, init) => {
      attempts += 1;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
    };
    const res = await buildPublicClient(URL, "anon", deadFetch, 20).from("spots").select("id").retry(false);
    expect(res.error?.message).toMatch(/Nessuna risposta/);
    expect(attempts).toBe(1);
  });
});
