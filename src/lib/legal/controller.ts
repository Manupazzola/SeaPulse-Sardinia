/**
 * Chi risponde di SeaPulse nelle pagine legali (`/privacy`, `/avvertenze`).
 * Il titolare del trattamento va indicato per nome con un contatto (GDPR art. 13):
 * finché i campi sono vuoti le pagine mostrano un segnaposto evidente in locale
 * e la build di produzione si ferma (mai un'informativa senza titolare online).
 *
 * L'email finisce nel sorgente pubblico (repo vetrina): solo l'indirizzo del
 * progetto, mai quello personale. È un inoltro (docs/email-setup.md): se smette
 * di ricevere, le richieste GDPR vanno perse.
 */
export type LegalContact = { name: string; email: string };

export const LEGAL_CONTACT: LegalContact = {
  name: "Emanuele Pazzola",
  email: "privacy@seapulse.it",
};

/** Data dell'ultima modifica sostanziale di informativa e avvertenze (ora italiana). */
export const LEGAL_UPDATED_AT = "1 gennaio 2027";

export const PRIVACY_PATH = "/privacy";
export const TERMS_PATH = "/avvertenze";

export const MISSING_CONTACT = "[DA COMPLETARE]";

/**
 * Contatto pronto da mostrare. Campi vuoti: segnaposto in sviluppo, errore in
 * produzione, così `npm run build` (obbligatorio prima del push) lo blocca.
 */
export function resolveLegalContact(contact: LegalContact, nodeEnv: string | undefined): LegalContact {
  const name = contact.name.trim();
  const email = contact.email.trim();
  if (name && email) return { name, email };
  if (nodeEnv === "production") {
    throw new Error("Pagine legali: manca il titolare in src/lib/legal/controller.ts (LEGAL_CONTACT)");
  }
  return { name: name || MISSING_CONTACT, email: email || MISSING_CONTACT };
}
