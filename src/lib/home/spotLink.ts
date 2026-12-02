/**
 * Link diretto a uno spot: `/?spot=<slug>`. Lo usano le notifiche (il tocco
 * apre la scheda dello spot) e chiunque voglia condividere uno spot. Lo slug
 * e non l'id: leggibile e stabile anche se il DB venisse ricaricato.
 */
export const SPOT_PARAM = "spot";

export function spotLinkPath(slug: string): string {
  return `/?${SPOT_PARAM}=${encodeURIComponent(slug)}`;
}

/** Lo spot chiesto dal link (query string della pagina), null se manca o non esiste. */
export function spotFromSearch<S extends { slug: string }>(search: string, spots: readonly S[]): S | null {
  const slug = new URLSearchParams(search).get(SPOT_PARAM);
  if (!slug) return null;
  return spots.find((s) => s.slug === slug) ?? null;
}
