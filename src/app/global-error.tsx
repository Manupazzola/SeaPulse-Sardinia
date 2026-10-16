"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

// Ultima rete: un errore che rompe il layout radice. Sostituisce l'intera
// pagina, quindi niente globals.css né tema dell'app (v. docs Next su
// global-error): stili minimi in linea che seguono il tema del sistema.
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="it">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          padding: 16,
          fontFamily: "system-ui, sans-serif",
          colorScheme: "light dark",
          textAlign: "center",
        }}
      >
        <title>SeaPulse</title>
        <main>
          <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>Qualcosa è andato storto</h1>
          <p style={{ margin: "0 0 16px", opacity: 0.8 }}>
            L&apos;errore è stato registrato. Riprova tra poco.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ padding: "10px 20px", fontSize: 16, borderRadius: 8, cursor: "pointer" }}
          >
            Riprova
          </button>
        </main>
      </body>
    </html>
  );
}
