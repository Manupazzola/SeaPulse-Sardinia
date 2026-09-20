"use client";

import { useState } from "react";
import type { AuthError, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { SurfLevel } from "@/lib/home/surfLevel";

type Mode = "login" | "signup";

/** Messaggi specifici per i casi noti — altrimenti un generico "riprova". */
function describeSignUpError(error: AuthError): string {
  if (error.code === "over_email_send_rate_limit") {
    return "Troppi tentativi ravvicinati: riprova tra qualche minuto.";
  }
  if (error.code === "user_already_exists" || error.message.includes("already registered")) {
    return "Esiste già un account con questa email.";
  }
  if (error.code === "weak_password") {
    return "Password troppo debole: usane una più lunga o complessa.";
  }
  return "Non sono riuscito a creare l'account. Riprova.";
}

const LEVEL_LABEL: Record<SurfLevel, string> = {
  principiante: "Principiante",
  praticante: "Praticante",
};

type Props = {
  open: boolean;
  onClose: () => void;
  user: User | null;
  surfLevel: SurfLevel;
};

/**
 * Un solo modale per login/registrazione/stato account: mai un prompt che
 * si apre da solo (l'utente lo apre dal bottone account), niente livello
 * scelto scheda per scheda — si sceglie una volta in fase di registrazione
 * e da lì in poi l'app lo applica in automatico (vedi useAuth.ts).
 */
export function AuthModal({ open, onClose, user, surfLevel }: Props) {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [level, setLevel] = useState<SurfLevel>("principiante");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);

  if (!open) return null;

  const resetAndClose = () => {
    setEmail("");
    setPassword("");
    setError(null);
    setCheckEmail(false);
    setLoading(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const supabase = createClient();

    if (mode === "login") {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      setLoading(false);
      if (signInError) {
        setError("Email o password non corrette.");
        return;
      }
      resetAndClose();
      return;
    }

    // Registrazione: il livello scelto qui viaggia in user_metadata — non
    // possiamo ancora scrivere su user_sport_levels perché senza conferma
    // email non c'è una sessione autenticata (RLS lo impedirebbe). Verrà
    // sincronizzato in automatico al primo login (useAuth.ts).
    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { surf_level: level } },
    });
    setLoading(false);
    if (signUpError) {
      setError(describeSignUpError(signUpError));
      return;
    }
    if (data.session) {
      resetAndClose();
    } else {
      setCheckEmail(true);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    await createClient().auth.signOut();
    setLoading(false);
    resetAndClose();
  };

  // Login e registrazione sono la stessa cosa con OAuth: Supabase crea
  // l'account al primo accesso se non esiste già. Il browser lascia questa
  // pagina per andare su Google, quindi non c'è altro da gestire qui oltre
  // all'eventuale errore nell'avvio del flusso. Chi arriva così non ha
  // scelto un livello in un form (non esiste con OAuth): parte dal default
  // e potrà cambiarlo in futuro (vedi useAuth.ts, nessun crash o buco).
  const handleGoogleAuth = async () => {
    setError(null);
    setLoading(true);
    const { error: oauthError } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (oauthError) {
      setLoading(false);
      setError("Non sono riuscito ad avviare l'accesso con Google. Riprova.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/50 p-4"
      onClick={resetAndClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-line bg-panel p-5 shadow-[0_20px_60px_rgb(0_0_0/0.4)]"
        onClick={(e) => e.stopPropagation()}
      >
        {user ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <h2 className="text-[16px] font-semibold text-ink">Il tuo account</h2>
              <button
                type="button"
                onClick={resetAndClose}
                aria-label="Chiudi"
                className="-mr-1 -mt-1 flex h-8 w-8 items-center justify-center rounded-lg text-ink-3 hover:bg-card-2 hover:text-ink"
              >
                <CloseIcon />
              </button>
            </div>

            <div className="rounded-xl border border-line bg-card/70 px-3 py-2.5">
              <span className="block text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">
                Email
              </span>
              <span className="text-[13px] text-ink">{user.email}</span>
            </div>

            <div className="rounded-xl border border-line bg-card/70 px-3 py-2.5">
              <span className="block text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">
                Livello surf
              </span>
              <span className="text-[13px] text-ink">{LEVEL_LABEL[surfLevel]}</span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loading}
              className="rounded-lg border border-line px-3 py-2 text-[13px] font-medium text-ink-2 transition-colors hover:bg-card-2 hover:text-ink disabled:opacity-50"
            >
              Esci
            </button>
          </div>
        ) : checkEmail ? (
          <div className="flex flex-col gap-3">
            <h2 className="text-[16px] font-semibold text-ink">Controlla la tua email</h2>
            <p className="text-[13px] leading-snug text-ink-2">
              Ti abbiamo inviato un link di conferma a <strong>{email}</strong>. Apri il link per
              attivare l&apos;account, poi torna qui ad accedere.
            </p>
            <button
              type="button"
              onClick={resetAndClose}
              className="self-start rounded-lg bg-data px-3 py-1.5 text-[13px] font-semibold text-on-accent transition-colors hover:bg-accent-soft"
            >
              Ho capito
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div className="flex gap-1 rounded-lg bg-card p-1">
                <button
                  type="button"
                  onClick={() => setMode("login")}
                  className={`rounded-md px-3 py-1 text-[13px] font-medium transition-colors ${
                    mode === "login" ? "bg-data text-on-accent" : "text-ink-2 hover:text-ink"
                  }`}
                >
                  Accedi
                </button>
                <button
                  type="button"
                  onClick={() => setMode("signup")}
                  className={`rounded-md px-3 py-1 text-[13px] font-medium transition-colors ${
                    mode === "signup" ? "bg-data text-on-accent" : "text-ink-2 hover:text-ink"
                  }`}
                >
                  Registrati
                </button>
              </div>
              <button
                type="button"
                onClick={resetAndClose}
                aria-label="Chiudi"
                className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-3 hover:bg-card-2 hover:text-ink"
              >
                <CloseIcon />
              </button>
            </div>

            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg border border-line px-3 py-2 text-[13px] font-medium text-ink transition-colors hover:bg-card-2 disabled:opacity-50"
            >
              <GoogleIcon />
              Continua con Google
            </button>

            <div className="flex items-center gap-2 text-[11px] text-ink-3">
              <span className="h-px flex-1 bg-line" />
              oppure
              <span className="h-px flex-1 bg-line" />
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-ink-3">
                  Email
                </span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-ink-3">
                  Password
                </span>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
                />
              </label>

              {mode === "signup" && (
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-ink-3">
                    Livello surf
                  </span>
                  <div className="flex gap-1">
                    {(["principiante", "praticante"] as const).map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setLevel(l)}
                        aria-pressed={level === l}
                        className={`flex-1 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                          level === l
                            ? "bg-line text-ink"
                            : "border border-line text-ink-2 hover:bg-card-2"
                        }`}
                      >
                        {LEVEL_LABEL[l]}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {error && <p className="text-[12px] text-risk-red">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="mt-1 rounded-lg bg-data px-3 py-2 text-[13px] font-semibold text-on-accent transition-colors hover:bg-accent-soft disabled:opacity-50"
              >
                {loading ? "Un attimo…" : mode === "login" ? "Accedi" : "Crea account"}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden>
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.62z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.35 0-4.34-1.58-5.05-3.71H.96v2.33A9 9 0 0 0 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.95 10.71A5.4 5.4 0 0 1 3.67 9c0-.59.1-1.17.28-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.04l2.99-2.33z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.51.46 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l2.99 2.33C4.66 5.16 6.65 3.58 9 3.58z"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}
