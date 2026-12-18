"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { AuthError, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { useSessionHistory } from "@/lib/home/useSessionHistory";
import { crowdLevelLabel } from "@/lib/home/crowdLevel";
import { intlLocale, t, tParts } from "@/lib/i18n/t";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Logo } from "@/components/ui/Logo";
import { CUSTOM_AVATAR_KEY, hasCustomAvatar, resizeToAvatar } from "@/lib/home/avatar";
import { trackEvent } from "@/lib/analytics/analytics";
import { useIsCalibrationAdmin } from "@/lib/calibration/useIsCalibrationAdmin";
import { Avatar } from "./Avatar";
import { DISPLAY_NAME_MAX, type ProfileState } from "@/lib/home/useProfile";
import { unregisterThisDevice, type PushAlertsState } from "@/lib/push/usePushAlerts";
import { PushAlertsCard } from "./PushAlertsCard";
import { LEGAL_CONTACT, PRIVACY_PATH, TERMS_PATH } from "@/lib/legal/controller";
import { NEW_PASSWORD_PATH } from "@/lib/supabase/redirectPath";

/** "reset": password dimenticata, si chiede solo l'email per il link di recupero. */
type Mode = "login" | "signup" | "reset";

/** Messaggi specifici per i casi noti — altrimenti un generico "riprova". */
function describeSignUpError(error: AuthError): string {
  if (error.code === "over_email_send_rate_limit") {
    return t("auth.error.rateLimit");
  }
  if (error.code === "user_already_exists" || error.message.includes("already registered")) {
    return t("auth.error.exists");
  }
  if (error.code === "weak_password") {
    return t("auth.error.weakPassword");
  }
  return t("auth.error.signup");
}

const sessionDateFormatter = new Intl.DateTimeFormat(intlLocale(), {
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
  /** Profilo pubblico (nome visibile, recensioni anonime): vedi useProfile.ts. */
  profile: ProfileState;
  /** Avvisi sui preferiti su questo dispositivo (vedi usePushAlerts.ts). */
  pushAlerts: PushAlertsState;
  favoritesCount: number;
};

/**
 * Un solo modale per login/registrazione/stato account: mai un prompt che
 * si apre da solo (l'utente lo apre dal bottone account).
 *
 * Intestazione con badge+titolo+sottotitolo che cambia per stato, invece del
 * solo tab switcher in un angolo — stesso linguaggio "instrument panel" del
 * resto dell'app (accento ciano, sfondo con blur, card arrotondate).
 */
export function AuthModal({ open, onClose, user, profile, pushAlerts, favoritesCount }: Props) {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const isCalibrationAdmin = useIsCalibrationAdmin(user);
  const avatarInput = useRef<HTMLInputElement>(null);
  const { entries: sessionHistory, loading: sessionHistoryLoading } = useSessionHistory(
    user?.id ?? null,
    open && !!user,
  );

  // Tornando indietro da Google (tasto "Indietro" o errore del provider) il browser
  // può riprendere la pagina dalla cache così com'era, col pulsante fermo su
  // "Un attimo…": al ritorno lo si sblocca.
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setLoading(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  if (!open) return null;

  const resetAndClose = () => {
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setError(null);
    setCheckEmail(false);
    setResetSent(false);
    if (mode === "reset") setMode("login");
    setAvatarError(null);
    setLoading(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const supabase = createClient();

    if (mode === "reset") {
      // Il link della mail torna su /auth/callback (modelli predefiniti) o /auth/confirm (i nostri),
      // poi su /nuova-password. Stesso messaggio che l'account esista o no: non si rivela chi è iscritto.
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=${NEW_PASSWORD_PATH}`,
      });
      setLoading(false);
      if (resetError) {
        setError(t(resetError.code === "over_email_send_rate_limit" ? "auth.error.rateLimit" : "auth.error.reset"));
        return;
      }
      setResetSent(true);
      return;
    }

    if (mode === "login") {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      setLoading(false);
      if (signInError) {
        setError(t("auth.error.credentials"));
        return;
      }
      trackEvent("login", { method: "email" });
      resetAndClose();
      return;
    }

    // Con i modelli di mail predefiniti il link di conferma riporta qui: /auth/callback scambia il
    // codice e l'utente entra già (dallo stesso browser). Con i nostri modelli (supabase/templates/)
    // il link va invece su /auth/confirm, che funziona da qualsiasi dispositivo.
    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setLoading(false);
    if (signUpError) {
      setError(describeSignUpError(signUpError));
      return;
    }
    if (data.session) {
      trackEvent("login", { method: "signup" });
      resetAndClose();
    } else {
      setCheckEmail(true);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    // prima del logout (serve la sessione): chi entra dopo su questo telefono non riceve gli avvisi di questo account
    await unregisterThisDevice();
    await createClient().auth.signOut();
    setLoading(false);
    resetAndClose();
  };

  // Login e registrazione sono la stessa cosa con OAuth: Supabase crea
  // l'account al primo accesso se non esiste già. Il browser lascia questa
  // pagina per andare su Google, quindi non c'è altro da gestire qui oltre
  // all'eventuale errore nell'avvio del flusso.
  const handleGoogleAuth = async () => {
    setError(null);
    setLoading(true);
    const { error: oauthError } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (oauthError) {
      setLoading(false);
      setError(t("auth.error.google"));
      return;
    }
    // Il browser sta andando su Google: conta l'avvio dell'accesso, non il
    // suo esito (dopo il ritorno la pagina riparte da zero).
    trackEvent("login", { method: "google" });
  };

  // Foto profilo: il file passa da /api/avatar (storage), poi il link si
  // salva in user_metadata con updateUser — che aggiorna subito la sessione,
  // quindi bottone account e scheda cambiano da soli (useAuth).
  const withAccessToken = async () => {
    const { data } = await createClient().auth.getSession();
    return data.session?.access_token ?? null;
  };

  const handlePickAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      const token = await withAccessToken();
      if (!token) throw new Error("no session");
      const body = new FormData();
      body.append("file", await resizeToAvatar(file), "avatar.webp");
      const res = await fetch("/api/avatar", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body });
      if (!res.ok) throw new Error(`upload ${res.status}`);
      const { url } = (await res.json()) as { url: string };
      const { error: updateError } = await createClient().auth.updateUser({ data: { [CUSTOM_AVATAR_KEY]: url } });
      if (updateError) throw updateError;
    } catch {
      setAvatarError(t("account.photo.uploadError"));
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      const token = await withAccessToken();
      if (!token) throw new Error("no session");
      await fetch("/api/avatar", { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      const { error: updateError } = await createClient().auth.updateUser({ data: { [CUSTOM_AVATAR_KEY]: null } });
      if (updateError) throw updateError;
    } catch {
      setAvatarError(t("account.photo.removeError"));
    } finally {
      setAvatarBusy(false);
    }
  };

  const title = t(
    user
      ? "auth.title.account"
      : checkEmail
        ? "auth.title.checkEmail"
        : mode === "reset"
          ? "auth.title.reset"
          : mode === "login"
            ? "auth.title.login"
            : "auth.title.signup",
  );
  const subtitle =
    user || checkEmail
      ? null
      : t(mode === "reset" ? "auth.subtitle.reset" : mode === "login" ? "auth.subtitle.login" : "auth.subtitle.signup");

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={resetAndClose}
    >
      <div
        className="sp-scroll max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-line bg-panel shadow-[0_20px_60px_rgb(0_0_0/0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative bg-gradient-to-b from-accent/[0.12] to-transparent px-5 pb-4 pt-5">
          <button
            type="button"
            onClick={resetAndClose}
            aria-label={t("common.close")}
            className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-card-2 hover:text-ink"
          >
            <CloseIcon />
          </button>

          {user ? (
            // Account: la foto in alto è anche il modo per cambiarla (badge
            // fotocamera), azioni subito sotto il titolo — niente riquadro a parte.
            <div className="flex items-center gap-3.5">
              <input ref={avatarInput} type="file" accept="image/*" className="hidden" onChange={handlePickAvatar} />
              <button
                type="button"
                onClick={() => avatarInput.current?.click()}
                disabled={avatarBusy}
                aria-label={t("account.photo.changeAria")}
                className="relative shrink-0 rounded-full disabled:opacity-60"
              >
                <Avatar user={user} size={56} className="border border-accent/30 bg-card-2" />
                <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-panel bg-accent text-on-accent">
                  <CameraIcon />
                </span>
              </button>
              <div className="min-w-0">
                <h2 className="text-heading font-semibold text-ink">{title}</h2>
                <div className="mt-1 flex items-center gap-2 text-small font-medium">
                  {avatarBusy ? (
                    <span className="text-ink-3">{t("common.wait")}</span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => avatarInput.current?.click()}
                        className="text-accent-soft transition-colors hover:text-ink"
                      >
                        {t("account.photo.change")}
                      </button>
                      {hasCustomAvatar(user) && (
                        <>
                          <span aria-hidden className="text-ink-3">
                            ·
                          </span>
                          <button
                            type="button"
                            onClick={handleRemoveAvatar}
                            className="text-ink-2 transition-colors hover:text-ink"
                          >
                            {t("account.photo.remove")}
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              {checkEmail ? (
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-accent/30 bg-accent/10 text-accent">
                  <MailIcon />
                </div>
              ) : (
                <Logo className="pt-1" />
              )}
              <h2 className="mt-3 text-heading font-semibold text-ink">{title}</h2>
            </>
          )}
          {user && avatarError && <p className="mt-2 text-caption text-risk-red-ink">{avatarError}</p>}
          {subtitle && <p className="mt-1 text-small leading-snug text-ink-2">{subtitle}</p>}

          {!user && !checkEmail && (
            <div className="mt-4 flex gap-1 rounded-lg bg-card p-1">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`flex-1 rounded-md py-1.5 text-small font-medium transition-colors ${
                  mode === "login" ? "bg-accent text-on-accent" : "text-ink-2 hover:text-ink"
                }`}
              >
                {t("auth.tab.login")}
              </button>
              <button
                type="button"
                onClick={() => setMode("signup")}
                className={`flex-1 rounded-md py-1.5 text-small font-medium transition-colors ${
                  mode === "signup" ? "bg-accent text-on-accent" : "text-ink-2 hover:text-ink"
                }`}
              >
                {t("auth.tab.signup")}
              </button>
            </div>
          )}
        </div>

        <div className="px-5 pb-5">
          {user ? (
            <div className="flex flex-col gap-3">
              {/* Solo admin: un tocco dalla spiaggia al diario, senza scrivere il link */}
              {isCalibrationAdmin && (
                <Link
                  href="/admin/diario"
                  onClick={onClose}
                  className={buttonClass({ className: "min-h-12 text-body" })}
                >
                  {t("account.diary")}
                </Link>
              )}
              <PushAlertsCard state={pushAlerts} favoritesCount={favoritesCount} />
              {profile.profile && <PublicProfileCard state={profile} />}

              <Card>
                <span className="block type-overline font-medium text-ink-3">{t("account.email")}</span>
                <span className="text-small text-ink">{user.email}</span>
              </Card>

              <Card>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="type-overline font-medium text-ink-3">{t("account.myReviews")}</span>
                  {sessionHistory && (
                    <span className="tabular text-label text-ink-3">
                      {t("reviews.counts", {
                        first:
                          sessionHistory.reviews.length === 1
                            ? t("reviews.reviews.one")
                            : t("reviews.reviews.many", { count: sessionHistory.reviews.length }),
                        second:
                          sessionHistory.sessionCount === 1
                            ? t("reviews.sessions.one")
                            : t("reviews.sessions.many", { count: sessionHistory.sessionCount }),
                      })}
                    </span>
                  )}
                </div>
                {sessionHistoryLoading && !sessionHistory ? (
                  <p className="mt-1.5 text-caption text-ink-3">{t("common.loading")}</p>
                ) : !sessionHistory || sessionHistory.reviews.length === 0 ? (
                  <p className="mt-1.5 text-caption text-ink-3">{t("account.myReviews.empty")}</p>
                ) : (
                  <ul className="sp-scroll mt-1.5 flex max-h-[40dvh] flex-col gap-2 overflow-y-auto pr-1">
                    {sessionHistory.reviews.map((s) => (
                      <li key={s.id} className="rounded-lg bg-card px-2.5 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-caption font-medium text-ink">{s.spotName}</span>
                          <span className="shrink-0 text-label text-ink-3">{formatSessionDate(s.startedAt)}</span>
                        </div>
                        {(s.crowdLevel || s.verified) && (
                          <p className="mt-0.5 text-label text-ink-3">
                            {s.crowdLevel && crowdLevelLabel(s.crowdLevel)}
                            {s.verified && (
                              <span className="text-accent-soft">
                                {s.crowdLevel ? " · " : ""}
                                {t("reviews.verified")}
                              </span>
                            )}
                          </p>
                        )}
                        {s.hidden && (
                          <p className="mt-0.5 text-label font-medium text-risk-amber-ink">{t("account.review.hidden")}</p>
                        )}
                        {s.perceivedConditions && (
                          <p className="mt-0.5 text-caption leading-snug text-ink-2">{s.perceivedConditions}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Button variant="secondary" size="sm" onClick={handleLogout} disabled={loading} className="py-2">
                {t("account.logout")}
              </Button>

              <DeleteAccountCard onDeleted={resetAndClose} />

              {/* Dove leggere come sono trattati i dati */}
              <p className="text-center text-label text-ink-3">
                <Link href={PRIVACY_PATH} onClick={onClose} className="underline hover:text-ink-2">
                  {t("legal.privacy")}
                </Link>
                {" · "}
                <Link href={TERMS_PATH} onClick={onClose} className="underline hover:text-ink-2">
                  {t("legal.terms")}
                </Link>
              </p>
            </div>
          ) : checkEmail ? (
            <div className="flex flex-col gap-3">
              <p className="text-small leading-snug text-ink-2">
                {tParts("auth.checkEmail.body", {
                  email: (
                    <strong key="email" className="text-ink">
                      {email}
                    </strong>
                  ),
                })}
              </p>
              <Button size="sm" onClick={resetAndClose} className="self-start">
                {t("auth.checkEmail.ok")}
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {mode !== "reset" && (
                <>
                  <Button variant="secondary" onClick={handleGoogleAuth} disabled={loading} className="text-ink">
                    <GoogleIcon />
                    {t("auth.google")}
                  </Button>

                  <div className="flex items-center gap-2 text-label text-ink-3">
                    <span className="h-px flex-1 bg-line" />
                    {t("auth.or")}
                    <span className="h-px flex-1 bg-line" />
                  </div>
                </>
              )}

              {mode === "reset" && resetSent ? (
                <p className="text-small leading-snug text-ink-2">{t("auth.reset.sent", { email })}</p>
              ) : (
                <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="type-eyebrow font-medium text-ink-3">{t("auth.field.email")}</span>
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
                        className="w-full rounded-xl border border-line bg-surface py-2.5 pl-9 pr-3 text-small text-ink outline-none transition-shadow focus:border-accent focus:ring-2 focus:ring-accent/20"
                      />
                    </div>
                  </label>

                  {mode !== "reset" && (
                    <label className="flex flex-col gap-1">
                      <span className="type-eyebrow font-medium text-ink-3">{t("auth.field.password")}</span>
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
                          className="w-full rounded-xl border border-line bg-surface py-2.5 pl-9 pr-10 text-small text-ink outline-none transition-shadow focus:border-accent focus:ring-2 focus:ring-accent/20"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={t(showPassword ? "auth.password.hide" : "auth.password.show")}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink"
                        >
                          {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                        </button>
                      </div>
                    </label>
                  )}

                  {mode === "login" && (
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setMode("reset");
                      }}
                      className="-mt-1 self-start text-label text-ink-3 underline hover:text-ink-2"
                    >
                      {t("auth.forgot")}
                    </button>
                  )}

                  {error && <p className="text-caption text-risk-red-ink">{error}</p>}

                  <Button type="submit" disabled={loading} className="mt-1">
                    {loading
                      ? t("common.wait")
                      : t(
                          mode === "reset"
                            ? "auth.submit.reset"
                            : mode === "login"
                              ? "auth.submit.login"
                              : "auth.submit.signup",
                        )}
                  </Button>
                </form>
              )}

              {mode === "reset" && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setResetSent(false);
                    setMode("login");
                  }}
                  className="self-center text-label text-ink-3 underline hover:text-ink-2"
                >
                  {t("auth.reset.back")}
                </button>
              )}

              {/* Vale anche per Google, che crea l'account al primo accesso: per questo in entrambe le schede */}
              <p className="text-label leading-snug text-ink-3">
                {tParts("auth.legal", {
                  terms: (
                    <Link key="terms" href={TERMS_PATH} onClick={onClose} className="underline hover:text-ink-2">
                      {t("auth.legal.terms")}
                    </Link>
                  ),
                  privacy: (
                    <Link key="privacy" href={PRIVACY_PATH} onClick={onClose} className="underline hover:text-ink-2">
                      {t("auth.legal.privacy")}
                    </Link>
                  ),
                })}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Cancellazione dell'account (18/12/2026), in due tocchi: il primo apre la
 * conferma, il secondo cancella. Prima si stacca questo dispositivo dagli
 * avvisi (il browser smette di ricevere notifiche), poi `DELETE /api/account`
 * toglie foto e utente con tutti i dati collegati; infine si chiude la sessione
 * solo qui (`scope: "local"`: l'utente sul server non esiste più).
 */
function DeleteAccountCard({ onDeleted }: { onDeleted: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleDelete = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("no session");
      await unregisterThisDevice();
      const res = await fetch("/api/account", { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error(`delete ${res.status}`);
      await supabase.auth.signOut({ scope: "local" });
      onDeleted();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  if (!confirming) {
    return (
      <Button variant="quiet" size="sm" onClick={() => setConfirming(true)} className="self-center">
        {t("account.delete.open")}
      </Button>
    );
  }

  return (
    <Card>
      <p className="text-small font-semibold text-ink">{t("account.delete.title")}</p>
      <p className="mt-1 text-caption leading-snug text-ink-2">{t("account.delete.body")}</p>
      {failed && (
        <p className="mt-2 text-caption text-risk-red-ink">
          {t("account.delete.error", { email: LEGAL_CONTACT.email })}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <Button variant="secondary" size="sm" onClick={handleDelete} disabled={busy} className="flex-1">
          {busy ? t("common.wait") : t("account.delete.confirm")}
        </Button>
        <Button variant="quiet" size="sm" onClick={() => setConfirming(false)} disabled={busy}>
          {t("account.delete.cancel")}
        </Button>
      </div>
    </Card>
  );
}

/**
 * Come ti vedono gli altri nelle recensioni degli spot: nome visibile (mai
 * l'email) e interruttore anonimo. Il nome si salva uscendo dal campo o con Invio.
 */
function PublicProfileCard({ state }: { state: ProfileState }) {
  const current = state.profile!;
  const [draft, setDraft] = useState(current.displayName);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const saveName = async () => {
    const clean = draft.trim();
    if (!clean || clean === current.displayName) {
      setDraft(current.displayName);
      return;
    }
    setStatus("saving");
    setStatus((await state.setDisplayName(clean)) ? "saved" : "error");
  };

  return (
    <Card>
      <label className="block">
        <span className="flex items-baseline justify-between type-overline font-medium text-ink-3">
          {t("account.publicName")}
          <span className="normal-case tracking-normal">
            {status === "saving"
              ? t("account.publicName.saving")
              : status === "saved"
                ? t("account.publicName.saved")
                : status === "error"
                  ? t("account.publicName.error")
                  : ""}
          </span>
        </span>
        <input
          value={draft}
          maxLength={DISPLAY_NAME_MAX}
          onChange={(e) => {
            setDraft(e.target.value);
            setStatus("idle");
          }}
          onBlur={saveName}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          disabled={current.anonymousReviews}
          className="mt-1 w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-small text-ink outline-none focus:border-accent disabled:opacity-50"
        />
      </label>
      <div className="mt-2.5 flex items-center justify-between gap-3">
        <span className="min-w-0" id="anon-reviews-label">
          <span className="block text-small font-medium text-ink">{t("account.anonymous")}</span>
          <span className="block text-label leading-snug text-ink-3">{t("account.anonymous.hint")}</span>
        </span>
        {/* Interruttore vero (bottone), non una checkbox con pseudo-elemento:
            lì il pallino finiva decentrato. Binario 36×20, pallino 16 a 2px dal bordo. */}
        <button
          type="button"
          role="switch"
          aria-checked={current.anonymousReviews}
          aria-labelledby="anon-reviews-label"
          onClick={() => state.setAnonymousReviews(!current.anonymousReviews)}
          className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
            current.anonymousReviews ? "bg-data" : "bg-line"
          }`}
        >
          <span
            aria-hidden
            className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-panel shadow transition-transform motion-reduce:transition-none ${
              current.anonymousReviews ? "translate-x-4" : "translate-x-0"
            }`}
          />
        </button>
      </div>
    </Card>
  );
}

function CameraIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M2.5 5.5h2.2L6 3.5h4l1.3 2h2.2v7h-11z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="8" cy="9" r="2" stroke="currentColor" strokeWidth="1.6" />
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
      <path d="M5.8 8V5.8a3.2 3.2 0 0 1 6.4 0V8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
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
