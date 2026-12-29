import { describe, expect, test } from "bun:test";
import { BODY_OPENING_BLOCK_CASES } from "@brains/test-utils";
import {
  loadAskContent,
  publicAskContent,
  type AskContentReads,
} from "../src/ask-content";

/*
 * The copy as an ordinary read of the declared Ask copy hands it back: its
 * introduction is its content, its fields are its metadata.
 */
describe("public Ask content boundary", () => {
  test("exposes only bounded public copy", () => {
    expect(
      publicAskContent(
        {
          visibility: "public",
          content: "Authored introduction.",
          metadata: { title: "Authored welcome", topics: ["Authored topic"] },
        },
        "body",
      ),
    ).toEqual({
      title: "Authored welcome",
      topics: ["Authored topic"],
      introduction: "Authored introduction.",
    });
  });
  test("never exposes private or missing content", () => {
    expect(publicAskContent(null, "body")).toBeUndefined();
    for (const visibility of ["private", "unlisted", "trusted", ""]) {
      expect(
        publicAskContent({ visibility, content: "SECRET" }, "body"),
      ).toBeUndefined();
    }
  });
  test("omits malformed content instead of substituting prose", () => {
    expect(
      publicAskContent(
        {
          visibility: "public",
          content: "",
          metadata: { topics: "invalid" },
        },
        "body",
      ),
    ).toBeUndefined();
    expect(
      publicAskContent(
        { visibility: "public", content: "x".repeat(4001) },
        "body",
      ),
    ).toBeUndefined();
    expect(
      publicAskContent({ visibility: "public", content: "" }, "body"),
    ).toEqual({});
  });
});

/* An introduction is shown whole, whatever it opens with. */
describe.each(BODY_OPENING_BLOCK_CASES)(
  "an Ask introduction that opens with %s",
  (_name, body) => {
    test("is the introduction the chat shows", () => {
      expect(
        publicAskContent(
          {
            visibility: "public",
            content: body,
            metadata: { title: "Ask us" },
          },
          "body",
        ),
      ).toEqual({
        title: "Ask us",
        introduction: body.trim(),
      });
    });
  },
);

/* The copy is read in the form its type's ordinary read holds it. */
describe("loading the Ask copy", () => {
  const reads = (
    form: "body" | "document",
    content: string,
    metadata: Record<string, unknown> = {},
  ): AskContentReads => ({
    getEntity: async () => ({ visibility: "public", content, metadata }),
    getEntityReadForm: (type): "body" | "document" => {
      expect(type).toBe("ask-content");
      return form;
    },
  });

  test.each(BODY_OPENING_BLOCK_CASES)(
    "keeps a body that opens with %s as the introduction",
    async (_name, body) => {
      expect(
        await loadAskContent(reads("body", body, { title: "Ask us" })),
      ).toEqual({ title: "Ask us", introduction: body.trim() });
    },
  );

  test("reads a document's fields from its header", async () => {
    expect(
      await loadAskContent(
        reads("document", "---\ntitle: Ask us\n---\n\nIntroduction."),
      ),
    ).toEqual({ title: "Ask us", introduction: "Introduction." });
  });
});
