import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => "account" }));
vi.mock("@/lib/supabase/publicClient", () => ({ createPublicClient: () => "pubblico" }));

const { registerArchivedSpots, spotDataClient, isArchivedSpot } = await import("./spotDataClient");

describe("spotDataClient", () => {
  it("client pubblico per gli spot attivi, dell'account solo per gli archiviati registrati", () => {
    registerArchivedSpots([7]);
    expect(spotDataClient(7)).toBe("account");
    expect(spotDataClient(8)).toBe("pubblico");
    expect(spotDataClient(null)).toBe("pubblico");
    expect(isArchivedSpot(7)).toBe(true);
  });

  it("uscendo dall'admin la lista si svuota", () => {
    registerArchivedSpots([7]);
    registerArchivedSpots([]);
    expect(spotDataClient(7)).toBe("pubblico");
  });
});
