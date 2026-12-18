/** Foto profilo nello Storage: bucket pubblico, un file per utente (migrazione 0011). */
export const AVATAR_BUCKET = "avatars";

export const avatarPath = (userId: string) => `${userId}.webp`;
