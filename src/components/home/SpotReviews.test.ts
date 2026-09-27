import { describe, expect, it } from "vitest";
import { formatReviewDate } from "./SpotReviews";

describe("formatReviewDate", () => {
  const now = new Date("2026-09-27T20:00:00Z"); // 22:00 in Italia
  it("oggi / ieri / data, sempre in ora italiana", () => {
    expect(formatReviewDate("2026-09-27T08:22:00Z", now)).toBe("oggi, 10:22");
    expect(formatReviewDate("2026-09-26T08:22:00Z", now)).toBe("ieri, 10:22");
    expect(formatReviewDate("2026-09-21T08:18:00Z", now)).toBe("21 set, 10:18");
  });
});
