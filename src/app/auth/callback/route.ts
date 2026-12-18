import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/supabase/redirectPath";

/**
 * Destinazione del redirect OAuth (Google & co.) e dei link delle mail con i
 * modelli predefiniti di Supabase: arriva un `code` da scambiare per una
 * sessione — pattern standard PKCE di @supabase/ssr (funziona solo nel browser
 * che ha avviato il flusso). Poi si torna alla HOME, oppure a `?next=` se è un
 * percorso interno (es. /nuova-password dopo il link di recupero).
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next ?? ""}`);
    }
  }

  // Codice mancante o scambio fallito: si torna comunque alla HOME (o alla pagina
  // chiesta, che sa dire da sé "link scaduto"), senza sessione — default silenzioso.
  return NextResponse.redirect(`${origin}${next ?? ""}`);
}
