import type { User } from "@supabase/supabase-js";

/** Chiave in user_metadata della foto scelta in SeaPulse. NON `avatar_url`:
 *  quella la riscrive Google a ogni accesso con la sua foto. */
export const CUSTOM_AVATAR_KEY = "seapulse_avatar_url";

/** Lato dell'immagine caricata (quadrata): il bottone la mostra a 36 px,
 *  la scheda account a 44 — 256 basta anche per schermi 3x. */
export const AVATAR_SIZE_PX = 256;
export const AVATAR_MAX_BYTES = 512 * 1024;

function httpsUrl(value: unknown): string | null {
  return typeof value === "string" && value.startsWith("https://") ? value : null;
}

/** Foto profilo da mostrare: quella scelta qui, altrimenti quella di Google, altrimenti nessuna. */
export function avatarUrl(user: User | null): string | null {
  const meta = user?.user_metadata ?? {};
  return httpsUrl(meta[CUSTOM_AVATAR_KEY]) ?? httpsUrl(meta.avatar_url) ?? httpsUrl(meta.picture);
}

/** true se la foto mostrata è quella caricata dall'utente (quindi rimovibile). */
export function hasCustomAvatar(user: User | null): boolean {
  return httpsUrl(user?.user_metadata?.[CUSTOM_AVATAR_KEY]) !== null;
}

/** Ritaglia al centro in un quadrato e riduce a AVATAR_SIZE_PX, in WebP. */
export async function resizeToAvatar(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = AVATAR_SIZE_PX;
  const g = canvas.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    AVATAR_SIZE_PX,
    AVATAR_SIZE_PX,
  );
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob) throw new Error("Immagine non convertibile");
  return blob;
}
