import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { authenticatedUserId } from "@/lib/supabase/authenticatedUser";
import { AVATAR_BUCKET, avatarPath } from "@/lib/home/avatarStorage";
import { deleteAccount } from "@/lib/account/deleteAccount";

export const dynamic = "force-dynamic";

/**
 * Cancellazione dell'account dalla finestra dell'account (18/12/2026). Solo
 * chi fa la richiesta, riconosciuto dal proprio access token; la cancellazione
 * di `auth.users` richiede la chiave di servizio, per questo passa dal server.
 * Cosa sparisce e in che ordine: `src/lib/account/deleteAccount.ts`.
 */
export async function DELETE(request: Request) {
  const userId = await authenticatedUserId(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = createServiceClient();
  const result = await deleteAccount(userId, {
    removeAvatar: (id) => supabase.storage.from(AVATAR_BUCKET).remove([avatarPath(id)]),
    deleteUser: (id) => supabase.auth.admin.deleteUser(id),
  });

  if (!result.ok) {
    console.error(`Cancellazione account fallita (passo ${result.step})`, result.error);
    return NextResponse.json({ error: "Cancellazione fallita" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
