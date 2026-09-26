import { describe, expect, it } from "vitest";
import type { User } from "@supabase/supabase-js";
import { avatarUrl, CUSTOM_AVATAR_KEY, hasCustomAvatar } from "./avatar";

const user = (meta: Record<string, unknown>) => ({ user_metadata: meta }) as unknown as User;

describe("avatarUrl", () => {
  it("preferisce la foto scelta in SeaPulse a quella di Google", () => {
    const u = user({ [CUSTOM_AVATAR_KEY]: "https://x/mia.webp", avatar_url: "https://google/foto" });
    expect(avatarUrl(u)).toBe("https://x/mia.webp");
    expect(hasCustomAvatar(u)).toBe(true);
  });

  it("senza foto scelta usa quella di Google", () => {
    const u = user({ avatar_url: "https://google/foto" });
    expect(avatarUrl(u)).toBe("https://google/foto");
    expect(hasCustomAvatar(u)).toBe(false);
  });

  it("nessuna foto (registrazione email) o valori non https → null", () => {
    expect(avatarUrl(user({}))).toBeNull();
    expect(avatarUrl(user({ avatar_url: "javascript:alert(1)" }))).toBeNull();
    expect(avatarUrl(null)).toBeNull();
  });
});
