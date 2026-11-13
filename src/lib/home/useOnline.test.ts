import { describe, expect, it } from "vitest";
import { OFFLINE_SINCE_UNKNOWN, ONLINE, offlineNotice } from "./useOnline";

describe("offlineNotice", () => {
  it("in rete: nessun avviso", () => {
    expect(offlineNotice(ONLINE)).toBeNull();
  });

  it("offline da un'ora nota: la dice in ora italiana", () => {
    // 13/11/2026 13:32 UTC = 14:32 in Italia (ora solare)
    const notice = offlineNotice(Date.UTC(2026, 10, 13, 13, 32));
    expect(notice).toContain("14:32");
    expect(notice).toMatch(/^Sei offline dalle/);
  });

  it("offline da non si sa quando: nessuna ora inventata", () => {
    const notice = offlineNotice(OFFLINE_SINCE_UNKNOWN);
    expect(notice).toMatch(/^Sei offline:/);
    expect(notice).not.toMatch(/\d{2}:\d{2}/);
  });

  it("ha sempre un titolo prima dei due punti (lo usa Notice per il grassetto)", () => {
    for (const state of [OFFLINE_SINCE_UNKNOWN, Date.UTC(2026, 10, 13, 13, 32)]) {
      expect(offlineNotice(state)).toContain(": ");
    }
  });
});
