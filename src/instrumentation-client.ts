import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/monitoring/sentryOptions";

// Errori lato utente (browser) verso Sentry. Opzioni e filtri privacy in
// src/lib/monitoring/sentryOptions.ts.
Sentry.init(sentryOptions());
