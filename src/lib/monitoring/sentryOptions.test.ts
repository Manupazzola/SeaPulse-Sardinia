import { afterEach, describe, expect, it, vi } from "vitest";
import type { ErrorEvent } from "@sentry/nextjs";
import { scrubBreadcrumb, scrubEvent, sentryOptions, stripQuery } from "./sentryOptions";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("stripQuery", () => {
  it("toglie query e frammento", () => {
    expect(stripQuery("https://x.app/auth/callback?code=abc&next=/")).toBe(
      "https://x.app/auth/callback",
    );
    expect(stripQuery("/api/grid/waves#top")).toBe("/api/grid/waves");
  });

  it("lascia invariato un URL senza query", () => {
    expect(stripQuery("https://x.app/")).toBe("https://x.app/");
  });
});

describe("scrubEvent", () => {
  it("rimuove utente, intestazioni, cookie e query della richiesta", () => {
    const event = {
      type: undefined,
      user: { email: "a@b.it", ip_address: "1.2.3.4" },
      request: {
        url: "https://x.app/auth/callback?code=segreto",
        query_string: "code=segreto",
        cookies: { sb: "token" },
        headers: { authorization: "Bearer t" },
        data: { lat: 39.2 },
      },
    } as ErrorEvent;
    const out = scrubEvent(event);
    expect(out.user).toBeUndefined();
    expect(out.request).toEqual({ url: "https://x.app/auth/callback" });
  });
});

describe("scrubBreadcrumb", () => {
  it("toglie le query da url, from e to", () => {
    const out = scrubBreadcrumb({
      category: "navigation",
      data: { from: "/?a=1", to: "/auth/callback?code=x", url: "https://s.co/rest?select=*" },
    });
    expect(out.data).toEqual({ from: "/", to: "/auth/callback", url: "https://s.co/rest" });
  });
});

describe("sentryOptions", () => {
  it("spento in locale anche con la DSN", () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://k@o1.ingest.de.sentry.io/1");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "");
    expect(sentryOptions()).toMatchObject({ enabled: false, environment: "development" });
  });

  it("spento su Vercel senza DSN", () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "production");
    expect(sentryOptions().enabled).toBe(false);
  });

  it("acceso su Production e Preview con la DSN, senza dati personali", () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://k@o1.ingest.de.sentry.io/1");
    for (const env of ["production", "preview"]) {
      vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", env);
      expect(sentryOptions()).toMatchObject({
        enabled: true,
        environment: env,
        dataCollection: {
          userInfo: false,
          cookies: false,
          httpHeaders: false,
          httpBodies: [],
          urlQueryParams: false,
          stackFrameVariables: false,
        },
      });
    }
  });
});
