"use client";

import { useState } from "react";
import type { AuthError, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { SurfLevel } from "@/lib/home/surfLevel";
import { useSessionHistory } from "@/lib/home/useSessionHistory";
import { CROWD_LEVEL_LABEL } from "@/lib/home/crowdLevel";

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

const sessionDateFormatter = new Intl.DateTimeFormat("it-IT", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function formatSessionDate(iso: string): string {
  return sessionDateFormatter.format(new Date(iso));
}

type Props = {
  open: boolean;
  onClose: () => void;
  user: User | null;
  surfLevel: SurfLevel;
  /** true se l'utente è loggato ma non ha ancora scelto davvero un livello
   *  (tipico di un primo accesso con Google — vedi useAuth.ts). */
  needsLevelSetup: boolean;
  onSetSurfLevel: (level: SurfLevel) => Promise<void>;
};

/**
 * Un solo modale per login/registrazione/stato account: mai un prompt che
 * si apre da solo (l'utente lo apre dal bottone account) — con un'unica
 * eccezione voluta: se l'account è loggato ma senza un livello davvero
 * scelto (needsLevelSetup), il modale può essere aperto una volta da
 * page.tsx per chiederlo, perché in quel caso il default non è una
 * comodità ma un dato mancante che serve al resto dell'app.
 *
 * Intestazione con badge+titolo+sottotitolo che cambia per stato, invece del
 * solo tab switcher in un angolo — stesso linguaggio "instrument panel" del
 * resto dell'app (accento ciano, sfondo con blur, card arrotondate).
 */
export function AuthModal({ open, onClose, user, surfLevel, needsLevelSetup, onSetSurfLevel }: Props) {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [level, setLevel] = useState<SurfLevel>("principiante");
  const [pickedLevel, setPickedLevel] = useState<SurfLevel>("principiante");
  const [loading, setLoading] = useState(false);
  const [levelSaving, setLevelSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);
  const { entries: sessionHistory, loading: sessionHistoryLoading } = useSessionHistory(
    user?.id ?? null,
    open && !!user,
  );

  if (!open) return null;

  const resetAndClose = () => {
    setEmail("");
    setPassword("");
    setShowPassword(false);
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
  // potuto scegliere un livello (Google non lo sa) — vedi needsLevelSetup:
  // l'app lo chiederà esplicitamente al ritorno, invece di indovinare.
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

  const handleConfirmLevel = async () => {
    setLoading(true);
    await onSetSurfLevel(pickedLevel);
    setLoading(false);
    resetAndClose();
  };

  // Cambio livello dalla scheda account: si applica al tap, senza un
  // bottone "conferma" a parte — è una modifica di un valore già impostato,
  // non la scelta iniziale forzata di needsLevelSetup.
  const handleChangeLevel = async (l: SurfLevel) => {
    if (l === surfLevel || levelSaving) return;
    setLevelSaving(true);
    await onSetSurfLevel(l);
    setLevelSaving(false);
  };

  const showLevelSetup = user && needsLevelSetup;

  const badge = showLevelSetup ? (
    <WaveIcon />
  ) : user ? (
    <PersonIcon />
  ) : checkEmail ? (
    <MailIcon />
  ) : (
    <WaveIcon />
  );
  const title = showLevelSetup
    ? "Un'ultima cosa"
    : user
      ? "Il tuo account"
      : checkEmail
        ? "Controlla la tua email"
        : mode === "login"
          ? "Bentornato"
          : "Crea il tuo account";
  const subtitle = showLevelSetup
    ? "Che livello sei in acqua? Lo usiamo per calibrare le condizioni."
    : user
      ? null
      : checkEmail
        ? null
        : mode === "login"
          ? "Le condizioni dei tuoi spot ti aspettano."
          : "Il livello si sceglie una volta sola, poi l'app se lo ricorda.";

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={resetAndClose}
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-panel shadow-[0_20px_60px_rgb(0_0_0/0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative bg-gradient-to-b from-accent/[0.12] to-transparent px-5 pb-4 pt-5">
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Chiudi"
            className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-card-2 hover:text-ink"
          >
            <CloseIcon />
          </button>

          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-accent/30 bg-accent/10 text-accent">
            {badge}
          </div>

          <h2 className="mt-3 text-[19px] font-semibold leading-tight tracking-[-0.01em] text-ink">
            {title}
          </h2>
          {subtitle && <p className="mt-1 text-[13px] leading-snug text-ink-2">{subtitle}</p>}

          {!user && !checkEmail && (
            <div className="mt-4 flex gap-1 rounded-lg bg-card p-1">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`flex-1 rounded-md py-1.5 text-[13px] font-medium transition-colors ${
                  mode === "login" ? "bg-data text-on-accent" : "text-ink-2 hover:text-ink"
                }`}
              >
                Accedi
              </button>
              <button
                type="button"
                onClick={() => setMode("signup")}
                className={`flex-1 rounded-md py-1.5 text-[13px] font-medium transition-colors ${
                  mode === "signup" ? "bg-data text-on-accent" : "text-ink-2 hover:text-ink"
                }`}
              >
                Registrati
              </button>
            </div>
          )}
        </div>

        <div className="px-5 pb-5">
          {showLevelSetup ? (
            <div className="flex flex-col gap-3">
              <div className="flex gap-1 rounded-xl bg-card p-1">
                {(["principiante", "praticante"] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setPickedLevel(l)}
                    aria-pressed={pickedLevel === l}
                    className={`flex-1 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
                      pickedLevel === l ? "bg-line text-ink" : "text-ink-2 hover:text-ink"
                    }`}
                  >
                    {LEVEL_LABEL[l]}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleConfirmLevel}
                disabled={loading}
                className="rounded-xl bg-data py-2.5 text-[13px] font-semibold text-on-accent transition-colors hover:bg-accent-soft disabled:opacity-50"
              >
                {loading ? "Un attimo…" : "Conferma"}
              </button>
            </div>
          ) : user ? (
            <div className="flex flex-col gap-3">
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
                <div className="mt-1.5 flex gap-1 rounded-lg bg-card p-1">
                  {(["principiante", "praticante"] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => handleChangeLevel(l)}
                      disabled={levelSaving}
                      aria-pressed={surfLevel === l}
                      className={`flex-1 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors disabled:opacity-60 ${
                        surfLevel === l ? "bg-line text-ink" : "text-ink-2 hover:text-ink"
                      }`}
                    >
                      {LEVEL_LABEL[l]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-line bg-card/70 px-3 py-2.5">
                <span className="block text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">
                  Le mie sessioni
                </span>
                {sessionHistoryLoading ? (
                  <p className="mt-1.5 text-[12px] text-ink-3">Carico…</p>
                ) : !sessionHistory || sessionHistory.length === 0 ? (
                  <p className="mt-1.5 text-[12px] text-ink-3">
                    Nessuna sessione ancora registrata — parte quando tocchi &quot;Sto entrando in
                    acqua&quot; nella scheda di uno spot.
                  </p>
                ) : (
                  <ul className="sp-scroll mt-1.5 flex max-h-44 flex-col gap-2 overflow-y-auto pr-1">
                    {sessionHistory.map((s) => (
                      <li key={s.id} className="rounded-lg bg-card px-2.5 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[12px] font-medium text-ink">
                            {s.spotName}
                          </span>
                          <span className="shrink-0 text-[11px] text-ink-3">
                            {formatSessionDate(s.startedAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-ink-3">
                          {s.reviewSubmitted
                            ? [s.crowdLevel && CROWD_LEVEL_LABEL[s.crowdLevel], s.perceivedConditions]
                                .filter(Boolean)
                                .join(" · ")
                            : "Nessuna recensione"}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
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
              <p className="text-[13px] leading-snug text-ink-2">
                Ti abbiamo inviato un link di conferma a <strong className="text-ink">{email}</strong>.
                Apri il link per attivare l&apos;account, poi torna qui ad accedere.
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
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={handleGoogleAuth}
                disabled={loading}
                className="flex items-center justify-center gap-2 rounded-xl border border-line px-3 py-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-card-2 disabled:opacity-50"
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
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3">
                      <MailIcon small />
                    </span>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-line bg-surface py-2.5 pl-9 pr-3 text-[13px] text-ink outline-none transition-shadow focus:border-accent focus:ring-2 focus:ring-accent/20"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-ink-3">
                    Password
                  </span>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3">
                      <LockIcon />
                    </span>
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-line bg-surface py-2.5 pl-9 pr-10 text-[13px] text-ink outline-none transition-shadow focus:border-accent focus:ring-2 focus:ring-accent/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Nascondi password" : "Mostra password"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink"
                    >
                      {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                    </button>
                  </div>
                </label>

                {mode === "signup" && (
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-ink-3">
                      Livello surf
                    </span>
                    <div className="flex gap-1 rounded-xl bg-card p-1">
                      {(["principiante", "praticante"] as const).map((l) => (
                        <button
                          key={l}
                          type="button"
                          onClick={() => setLevel(l)}
                          aria-pressed={level === l}
                          className={`flex-1 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                            level === l ? "bg-line text-ink" : "text-ink-2 hover:text-ink"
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
                  className="mt-1 rounded-xl bg-data py-2.5 text-[13px] font-semibold text-on-accent transition-colors hover:bg-accent-soft disabled:opacity-50"
                >
                  {loading ? "Un attimo…" : mode === "login" ? "Accedi" : "Crea account"}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function WaveIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
      <path
        d="M2 12.5c1.4 0 1.4-2 2.8-2s1.4 2 2.8 2 1.4-2 2.8-2 1.4 2 2.8 2 1.4-2 2.8-2 1.4 2 2.8 2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M2 16.5c1.4 0 1.4-2 2.8-2s1.4 2 2.8 2 1.4-2 2.8-2 1.4 2 2.8 2 1.4-2 2.8-2 1.4 2 2.8 2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.5"
      />
      <circle cx="14.5" cy="4.5" r="2.5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function PersonIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
      <circle cx="9" cy="6" r="2.9" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M3.2 15.2c.8-3.2 3.2-5.1 5.8-5.1s5 1.9 5.8 5.1"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MailIcon({ small = false }: { small?: boolean }) {
  const s = small ? 15 : 18;
  return (
    <svg width={s} height={s} viewBox="0 0 18 18" fill="none" aria-hidden>
      <rect x="2" y="4" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="m2.8 4.8 6.2 5 6.2-5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 18 18" fill="none" aria-hidden>
      <rect x="3.5" y="8" width="11" height="7.5" rx="1.8" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M5.8 8V5.8a3.2 3.2 0 0 1 6.4 0V8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden>
      <path
        d="M1.5 9S4.5 3.5 9 3.5 16.5 9 16.5 9 13.5 14.5 9 14.5 1.5 9 1.5 9Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="9" cy="9" r="2.3" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden>
      <path
        d="M2.6 2.6l12.8 12.8M7.6 7.75a2.3 2.3 0 0 0 3.2 3.2M5.3 5.2C3.2 6.4 1.5 9 1.5 9s3 5.5 7.5 5.5c1.3 0 2.5-.4 3.5-1.05M9 3.5c4.5 0 7.5 5.5 7.5 5.5s-.6 1.1-1.7 2.35"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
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
