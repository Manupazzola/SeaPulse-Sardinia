/**
 * Cancellazione dell'account (GDPR art. 17), chiamata da `DELETE /api/account`.
 *
 * Ordine voluto:
 * 1. foto profilo nello Storage (`avatars/<user_id>.webp`): non è collegata a
 *    `auth.users`, quindi non sparirebbe da sola e resterebbe pubblica;
 * 2. utente in `auth.users`: tutte le tabelle con dati personali lo referenziano
 *    con `on delete cascade` (profiles, sessions con recensioni, review_reports,
 *    favorite_spots, push_subscriptions, push_alerts_sent, calibration_*,
 *    user_sport_levels), quindi spariscono insieme.
 * Se il primo passo fallisce ci si ferma: l'account resta intero e si può
 * riprovare, invece di lasciare una foto pubblica senza più un proprietario.
 */
export type DeleteAccountSteps = {
  removeAvatar: (userId: string) => Promise<{ error: unknown }>;
  deleteUser: (userId: string) => Promise<{ error: unknown }>;
};

export type DeleteAccountResult = { ok: true } | { ok: false; step: "avatar" | "user"; error: unknown };

export async function deleteAccount(userId: string, steps: DeleteAccountSteps): Promise<DeleteAccountResult> {
  const avatar = await steps.removeAvatar(userId);
  if (avatar.error) return { ok: false, step: "avatar", error: avatar.error };

  const user = await steps.deleteUser(userId);
  if (user.error) return { ok: false, step: "user", error: user.error };

  return { ok: true };
}
