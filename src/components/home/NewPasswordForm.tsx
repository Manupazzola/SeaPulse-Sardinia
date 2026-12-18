"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/home/useAuth";
import { t } from "@/lib/i18n/t";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

/**
 * Nuova password dopo il link di recupero (18/12/2026). Il link della mail passa da
 * /auth/confirm (o /auth/callback con i modelli predefiniti), che apre la sessione e
 * porta qui: con la sessione si sceglie la password, senza si spiega che il link non
 * vale più. Stessa lunghezza minima della registrazione (6, come Supabase).
 */
export function NewPasswordForm() {
  const { user, loading } = useAuth();
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error" | "weak">("idle");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("saving");
    const { error } = await createClient().auth.updateUser({ password });
    if (!error) setStatus("saved");
    else setStatus(error.code === "weak_password" ? "weak" : "error");
  };

  if (loading) return <p className="text-small text-ink-3">{t("common.loading")}</p>;

  if (status === "saved") {
    return (
      <Card>
        <p className="text-small text-ink">{t("newPassword.saved")}</p>
        <Link href="/" className={buttonClass({ className: "mt-3 w-full" })}>
          {t("newPassword.toMap")}
        </Link>
      </Card>
    );
  }

  if (!user) {
    return (
      <Card>
        <p className="text-small leading-snug text-ink-2">{t("newPassword.expired")}</p>
        <Link href="/" className={buttonClass({ variant: "secondary", className: "mt-3 w-full" })}>
          {t("newPassword.toMap")}
        </Link>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="type-eyebrow font-medium text-ink-3">{t("newPassword.field")}</span>
        <input
          type={visible ? "text" : "password"}
          required
          minLength={6}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-small text-ink outline-none transition-shadow focus:border-accent focus:ring-2 focus:ring-accent/20"
        />
      </label>
      <Button type="button" variant="quiet" size="sm" onClick={() => setVisible((v) => !v)} className="self-start px-0">
        {t(visible ? "auth.password.hide" : "auth.password.show")}
      </Button>
      {status === "error" && <p className="text-caption text-risk-red-ink">{t("newPassword.error")}</p>}
      {status === "weak" && <p className="text-caption text-risk-red-ink">{t("auth.error.weakPassword")}</p>}
      <Button type="submit" disabled={status === "saving"}>
        {status === "saving" ? t("common.wait") : t("newPassword.submit")}
      </Button>
    </form>
  );
}
