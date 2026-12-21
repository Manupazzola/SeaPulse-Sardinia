import type { User } from "@supabase/supabase-js";

export const DISPLAY_NAME_MAX = 40;

/**
 * Nome visibile di partenza: quello di Google se c'è, altrimenti "Surfista" con un numero
 * di 4 cifre preso dall'id (stabile per l'utente). Mai niente dell'email (18/12/2026: prima
 * era la parte prima della @, che spesso è nome e cognome). Il numero lo distingue da
 * "Surfista" senza numero, che è l'etichetta delle recensioni anonime.
 */
export function defaultDisplayName(user: Pick<User, "id" | "user_metadata">): string {
  const meta = user.user_metadata ?? {};
  const fromProvider = [meta.full_name, meta.name].find((v) => typeof v === "string" && v.trim()) as
    | string
    | undefined;
  return fromProvider?.trim().slice(0, DISPLAY_NAME_MAX) || numberedDisplayName(user.id);
}

/** "Surfista NNNN": 4 cifre dalle ultime cifre esadecimali dell'id (uuid). */
export function numberedDisplayName(id: string): string {
  const hex = id.replace(/[^0-9a-f]/gi, "").slice(-6) || "0";
  return `Surfista ${String(parseInt(hex, 16) % 10000).padStart(4, "0")}`;
}

/**
 * Il nome pubblico è ancora quello messo in automatico prima del 18/12/2026, cioè
 * identico alla parte dell'email prima della @? (Decisione dell'autore, 19/12: si
 * rinominano solo questi; chi l'ha cambiato a mano lo tiene, anche se gli somiglia.)
 */
export function isEmailDerivedName(displayName: string, email: string | null | undefined): boolean {
  if (!email || !email.includes("@")) return false;
  const local = email.split("@")[0];
  return local.length > 0 && displayName === local;
}
