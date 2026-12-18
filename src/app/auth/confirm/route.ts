import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { parseEmailOtpType } from "@/lib/supabase/emailOtpType";
import { NEW_PASSWORD_PATH } from "@/lib/supabase/redirectPath";

/**
 * Destinazione dei link nelle mail di Supabase Auth (conferma registrazione,
 * cambio email, recupero password). Il modello della mail punta qui con
 * `token_hash` e `type` (v. `supabase/templates/`): la verifica avviene sul
 * server, quindi funziona anche se la mail si apre su un altro dispositivo o
 * browser (il `?code=` del flusso PKCE no: serve il verificatore salvato nel
 * browser che ha avviato il flusso).
 * Riuscita ⇒ sessione nei cookie e ritorno alla HOME già dentro, o alla pagina
 * della nuova password per il recupero. Link scaduto o già usato ⇒ HOME senza
 * sessione (o la pagina della nuova password, che lo dice).
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = parseEmailOtpType(searchParams.get("type"));

  if (tokenHash && type) {
    const supabase = await createClient();
    await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  }

  return NextResponse.redirect(type === "recovery" ? `${origin}${NEW_PASSWORD_PATH}` : origin);
}
