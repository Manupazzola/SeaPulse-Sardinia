import type { Breadcrumb, ErrorEvent, init } from "@sentry/nextjs";

type SentryInitOptions = NonNullable<Parameters<typeof init>[0]>;

// Opzioni di Sentry comuni a browser, server ed edge. Solo errori: niente
// tracing, niente Session Replay, niente dati personali (IP, email,
// coordinate GPS) — bastano a stare nel piano gratuito e nel GDPR.

type VercelEnv = "production" | "preview" | "development";

// Riferimenti statici: Next.js inlinea le NEXT_PUBLIC_* nel bundle browser
// solo così (v. src/config/env.ts). NEXT_PUBLIC_VERCEL_ENV la espone Vercel
// da sé; in locale manca ⇒ "development".
function vercelEnv(): VercelEnv {
  const value = process.env.NEXT_PUBLIC_VERCEL_ENV;
  return value === "production" || value === "preview" ? value : "development";
}

// Toglie query e frammento da un URL: i codici OAuth di /auth/callback?code=…
// o i parametri di ricerca non devono arrivare a Sentry.
export function stripQuery(url: string): string {
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    if (event.request.url) event.request.url = stripQuery(event.request.url);
    delete event.request.query_string;
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.data;
  }
  delete event.user;
  return event;
}

export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  const data = breadcrumb.data;
  if (data) {
    for (const key of ["url", "from", "to"]) {
      if (typeof data[key] === "string") data[key] = stripQuery(data[key]);
    }
  }
  return breadcrumb;
}

export function sentryOptions(): SentryInitOptions {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  const environment = vercelEnv();
  return {
    dsn,
    environment,
    // Attivo solo sui deploy Vercel (Production e Preview) e solo con la DSN:
    // in locale e senza variabile l'app funziona come prima, senza inviare nulla.
    enabled: Boolean(dsn) && environment !== "development",
    // Dalla v11 `sendDefaultPii` non esiste più: i dati personali si
    // spengono qui, e i predefiniti raccolgono tutto (IP e città compresi,
    // visto il 16/10 sul primo errore di prova).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
    },
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  };
}
