import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/ui/Logo";
import { NewPasswordForm } from "@/components/home/NewPasswordForm";
import { t } from "@/lib/i18n/t";

export const metadata: Metadata = {
  title: `${t("newPassword.title")} · SeaPulse`,
  robots: { index: false },
};

export default function NewPasswordPage() {
  return (
    <main className="min-h-dvh bg-surface text-ink">
      <div className="mx-auto max-w-sm px-4 pt-[calc(env(safe-area-inset-top)+32px)] pb-12">
        <header className="mb-6 flex items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2.5 text-heading font-semibold">
              <LogoMark height={22} />
              {t("newPassword.title")}
            </h1>
            <p className="mt-1 text-small text-ink-2">{t("newPassword.intro")}</p>
          </div>
          <Link href="/" className="shrink-0 pt-1 text-small text-accent">
            {t("newPassword.map")}
          </Link>
        </header>
        <NewPasswordForm />
      </div>
    </main>
  );
}
