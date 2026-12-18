import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { AVATAR_MAX_BYTES } from "@/lib/home/avatar";
import { AVATAR_BUCKET as BUCKET, avatarPath } from "@/lib/home/avatarStorage";
import { authenticatedUserId } from "@/lib/supabase/authenticatedUser";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Set(["image/webp", "image/jpeg", "image/png"]);

/**
 * Foto profilo: il client non scrive mai direttamente nello storage (nessuna
 * policy sul bucket), passa da qui col proprio access token. Il file va
 * sempre in `<user_id>.webp`, quindi ognuno può toccare solo la propria.
 * Il collegamento all'account (user_metadata) lo fa poi il client con
 * auth.updateUser, così la sessione si aggiorna subito da sola.
 */
export async function POST(request: Request) {
  const userId = await authenticatedUserId(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof Blob)) return NextResponse.json({ error: "File mancante" }, { status: 400 });
  if (!ALLOWED_TYPES.has(file.type)) return NextResponse.json({ error: "Formato non supportato" }, { status: 415 });
  if (file.size > AVATAR_MAX_BYTES) return NextResponse.json({ error: "File troppo grande" }, { status: 413 });

  const storage = createServiceClient().storage.from(BUCKET);
  const path = avatarPath(userId);
  const { error } = await storage.upload(path, file, { contentType: file.type, upsert: true });
  if (error) {
    console.error("Upload foto profilo fallito", error);
    return NextResponse.json({ error: "Upload fallito" }, { status: 500 });
  }
  // ?v= perché il percorso resta lo stesso a ogni cambio: senza, CDN e
  // browser continuerebbero a mostrare la foto vecchia.
  const url = `${storage.getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
  return NextResponse.json({ url });
}

export async function DELETE(request: Request) {
  const userId = await authenticatedUserId(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { error } = await createServiceClient().storage.from(BUCKET).remove([avatarPath(userId)]);
  if (error) {
    console.error("Rimozione foto profilo fallita", error);
    return NextResponse.json({ error: "Rimozione fallita" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
