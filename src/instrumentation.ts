import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/monitoring/sentryOptions";

// Errori lato server (route API, rendering) verso Sentry. Stesse opzioni del
// browser, v. src/lib/monitoring/sentryOptions.ts.
export function register() {
  Sentry.init(sentryOptions());
}

export const onRequestError = Sentry.captureRequestError;
