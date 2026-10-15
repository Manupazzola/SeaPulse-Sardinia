import { describe, expect, it, vi } from "vitest";
import { assertSafeTarget, supabaseTarget } from "./supabaseTarget";

const PROD = "https://ynpietibzxfbfugmjenl.supabase.co";
const DEV = "https://juheadgkntdquttaiymd.supabase.co";

describe("supabaseTarget", () => {
  it("riconosce produzione, dev e progetti sconosciuti", () => {
    expect(supabaseTarget(PROD).label).toBe("PRODUZIONE");
    expect(supabaseTarget(DEV).label).toBe("dev");
    expect(supabaseTarget("https://altro.supabase.co").label).toBe("sconosciuto");
    expect(supabaseTarget(undefined)).toEqual({ ref: "", label: "sconosciuto" });
  });
});

describe("assertSafeTarget", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});

  it("lascia passare il dev", () => {
    expect(assertSafeTarget({ NEXT_PUBLIC_SUPABASE_URL: DEV }).label).toBe("dev");
  });

  it("ferma la produzione se non richiesta", () => {
    expect(() => assertSafeTarget({ NEXT_PUBLIC_SUPABASE_URL: PROD })).toThrow(/PRODUZIONE/);
  });

  it("lascia passare la produzione con SEAPULSE_ALLOW_PROD=1 o su GitHub Actions", () => {
    expect(assertSafeTarget({ NEXT_PUBLIC_SUPABASE_URL: PROD, SEAPULSE_ALLOW_PROD: "1" }).label).toBe("PRODUZIONE");
    expect(assertSafeTarget({ NEXT_PUBLIC_SUPABASE_URL: PROD, GITHUB_ACTIONS: "true" }).label).toBe("PRODUZIONE");
  });

  it("si ferma senza URL", () => {
    expect(() => assertSafeTarget({})).toThrow(/mancante/);
  });
});
