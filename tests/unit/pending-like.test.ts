import { describe, expect, it } from "vitest";
import { focusParamForLike } from "@/lib/reviews/pending-like";

describe("pending like focus (#293)", () => {
  it("builds stable element ids for scroll after sign-in", () => {
    expect(focusParamForLike({ kind: "review", id: "abc" })).toBe("review-abc");
    expect(focusParamForLike({ kind: "reply", id: "xyz" })).toBe("reply-xyz");
  });
});
