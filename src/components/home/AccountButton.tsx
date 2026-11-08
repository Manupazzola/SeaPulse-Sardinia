"use client";

import type { User } from "@supabase/supabase-js";
import { Avatar } from "./Avatar";
import { t } from "@/lib/i18n/t";

type Props = {
  user: User | null;
  onClick: () => void;
};

/** Icona persona (o foto profilo / iniziale se loggato) — apre AuthModal. Mai un
 *  prompt che compare da solo: l'utente lo apre lui stesso, qui e basta. */
export function AccountButton({ user, onClick }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t(user ? "account.button.user" : "account.button.guest")}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-panel/90 text-ink-2 shadow-[var(--sp-shadow-float)] backdrop-blur transition-colors hover:text-ink"
    >
      {user ? (
        <Avatar user={user} size={28} />
      ) : (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
          <circle cx="8" cy="5.4" r="2.6" stroke="currentColor" strokeWidth="1.4" />
          <path
            d="M2.8 14c.7-2.9 2.9-4.6 5.2-4.6s4.5 1.7 5.2 4.6"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      )}
    </button>
  );
}
