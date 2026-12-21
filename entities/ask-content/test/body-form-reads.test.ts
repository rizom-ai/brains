import { describe, expect, it } from "bun:test";
import { BODY_OPENING_BLOCK_CASES } from "@brains/test-utils";
import { createAskContent, parseAskContent } from "../src";

/**
 * An introduction is text, whatever it opens with: the document authored
 * from it reads it back whole, with or without fields above it.
 */
describe.each(BODY_OPENING_BLOCK_CASES)(
  "an introduction that opens with %s",
  (_name, introduction) => {
    it("is read back whole under authored fields", () => {
      expect(
        parseAskContent(createAskContent({ title: "Ask us" }, introduction)),
      ).toEqual({ title: "Ask us", introduction });
    });

    it("is read back whole with no fields at all", () => {
      expect(parseAskContent(createAskContent({}, introduction))).toEqual({
        introduction,
      });
    });
  },
);
