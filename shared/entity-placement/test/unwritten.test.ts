import { describe, expect, it } from "bun:test";
import { unwrittenFile } from "../src";

describe("unwrittenFile", () => {
  it("tells a file only begun from one that holds something", () => {
    expect(["", " \r\n\n", "\uFEFF"].map(unwrittenFile)).toEqual([
      "empty-content",
      "empty-content",
      "empty-content",
    ]);
    expect(["---", "---\n---\n", "---\r\n---\r\n"].map(unwrittenFile)).toEqual([
      "empty-frontmatter",
      "empty-frontmatter",
      "empty-frontmatter",
    ]);
    expect(
      ["a", "---\ntitle: Tea\n---\n", "---\n---\nText"].map(unwrittenFile),
    ).toEqual([undefined, undefined, undefined]);
  });
});
