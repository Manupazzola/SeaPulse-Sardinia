import { describe, expect, it } from "vitest";
import { wetsuitRecommendation } from "./wetsuit";

describe("wetsuitRecommendation", () => {
  it("segue le fasce esatte del brief", () => {
    expect(wetsuitRecommendation(27)).toBe("lycra");
    expect(wetsuitRecommendation(26)).toBe("lycra");
    expect(wetsuitRecommendation(25)).toBe("shorty_1_5mm");
    expect(wetsuitRecommendation(23)).toBe("shorty_1_5mm");
    expect(wetsuitRecommendation(22)).toBe("wetsuit_3_2mm");
    expect(wetsuitRecommendation(20)).toBe("wetsuit_3_2mm");
    expect(wetsuitRecommendation(19)).toBe("wetsuit_4_3mm");
    expect(wetsuitRecommendation(10)).toBe("wetsuit_4_3mm");
  });
});
