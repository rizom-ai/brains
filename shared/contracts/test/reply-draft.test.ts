import { describe, expect, it } from "bun:test";
import { replyDraftContract } from "../src";

describe("replyDraftContract", () => {
  it("carries a finding or nothing, never an empty one", () => {
    const { response } = replyDraftContract;
    expect(response.parse({ missing: null })).toEqual({ missing: null });
    expect(response.safeParse({ missing: "" }).success).toBe(false);
    expect(response.safeParse({}).success).toBe(false);
  });
});
