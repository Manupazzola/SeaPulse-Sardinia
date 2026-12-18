/** Pagina dove si sceglie la nuova password dopo il link di recupero. */
export const NEW_PASSWORD_PATH = "/nuova-password";

/**
 * Percorso interno a cui tornare dopo un link di Supabase (`?next=`), o null.
 * Solo percorsi dello stesso sito ("/qualcosa"): mai "//altro.sito" né indirizzi
 * completi, altrimenti il link della mail diventerebbe un rimbalzo verso siti esterni.
 */
export function safeNextPath(value: string | null): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  return value;
}
