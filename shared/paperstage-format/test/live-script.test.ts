import { describe, expect, it } from "bun:test";
import { paperstageLiveScript } from "../src";

describe("the live script", () => {
  it("is the library's browser bundle, which puts PaperstageLive on the page", () => {
    expect(paperstageLiveScript.length).toBeGreaterThan(10_000);
    expect(paperstageLiveScript).toContain("PaperstageLive");
    expect(paperstageLiveScript).not.toMatch(/^\s*export /m);
  });
});
