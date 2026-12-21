import { describe, expect, test } from "bun:test";
import { BODY_OPENING_BLOCK_CASES } from "@brains/test-utils";
import { publicAskContent } from "../src/ask-content";

/*
 * The copy as an ordinary read of the declared Ask copy hands it back: its
 * introduction is its content, its fields are its metadata.
 */
describe("public Ask content boundary", () => {
  test("exposes only bounded public copy", () => {
    expect(
      publicAskContent({
        visibility: "public",
        content: "Authored introduction.",
        metadata: { title: "Authored welcome", topics: ["Authored topic"] },
      }),
    ).toEqual({
      title: "Authored welcome",
      topics: ["Authored topic"],
      introduction: "Authored introduction.",
    });
  });
  test("never exposes private or missing content", () => {
    expect(publicAskContent(null)).toBeUndefined();
    for (const visibility of ["private", "unlisted", "trusted", ""]) {
      expect(
        publicAskContent({ visibility, content: "SECRET" }),
      ).toBeUndefined();
    }
  });
  test("omits malformed content instead of substituting prose", () => {
    expect(
      publicAskContent({
        visibility: "public",
        content: "",
        metadata: { topics: "invalid" },
      }),
    ).toBeUndefined();
    expect(
      publicAskContent({ visibility: "public", content: "x".repeat(4001) }),
    ).toBeUndefined();
    expect(publicAskContent({ visibility: "public", content: "" })).toEqual({});
  });
});

/* An introduction is shown whole, whatever it opens with. */
describe.each(BODY_OPENING_BLOCK_CASES)(
  "an Ask introduction that opens with %s",
  (_name, body) => {
    test("is the introduction the chat shows", () => {
      expect(
        publicAskContent({
          visibility: "public",
          content: body,
          metadata: { title: "Ask us" },
        }),
      ).toEqual({
        title: "Ask us",
        introduction: body.trim(),
      });
    });
  },
);
