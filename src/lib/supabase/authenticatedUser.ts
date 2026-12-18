import { createServiceClient } from "@/lib/supabase/service";

/**
 * Id dell'utente dal token `Authorization: Bearer <access token>` della
 * richiesta, verificato da Supabase Auth; null se manca o non è valido.
 * Per le route API che usano la chiave di servizio (`/api/avatar`, `/api/account`):
 * agiscono solo sui dati di chi ha fatto la richiesta.
 */
export async function authenticatedUserId(request: Request): Promise<string | null> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await createServiceClient().auth.getUser(token);
  return error || !data.user ? null : data.user.id;
}
