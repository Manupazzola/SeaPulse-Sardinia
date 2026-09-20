import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Destinazione del redirect OAuth (Google & co.): Supabase manda qui il
 * browser con un `code` da scambiare per una sessione — pattern standard
 * PKCE di @supabase/ssr. Da qui si torna sempre alla HOME: non c'è
 * nient'altro nell'app dietro un login.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(origin);
    }
  }

  // Codice mancante o scambio fallito: si torna comunque alla HOME, senza
  // sessione — l'utente resta semplicemente non loggato (default silenzioso,
  // stessa filosofia del resto del login: nessun messaggio invasivo).
  return NextResponse.redirect(origin);
}
