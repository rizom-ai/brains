import { describe, expect, it } from "bun:test";
import { BODY_OPENING_BLOCK_CASES } from "@brains/test-utils";
import {
  askContentFromRecord,
  fetchStyleGuide,
  styleGuideFromRecord,
} from "../src";

/**
 * An ordinary read of a declared style guide or Ask copy hands back its
 * body: text, whatever it opens with. Its fields are its metadata.
 */
describe.each(BODY_OPENING_BLOCK_CASES)(
  "a body read that opens with %s",
  (_name, body) => {
    it("is the style guide's guidance, whole", () => {
      expect(
        styleGuideFromRecord(
          { content: body, metadata: { name: "House style" } },
          "body",
        ),
      ).toEqual({ name: "House style", guidance: body });
    });

    it("is the guidance fetchStyleGuide answers", async () => {
      const guide = await fetchStyleGuide({
        getEntityReadForm: () => "body",
        getEntity: () =>
          Promise.resolve({
            id: "style-guide",
            content: body,
            metadata: { name: "House style" },
          }),
      });
      expect(guide).toEqual({ name: "House style", guidance: body });
    });

    it("is the Ask copy's introduction, whole", () => {
      expect(
        askContentFromRecord(
          { content: body, metadata: { title: "Ask us" } },
          "body",
        ),
      ).toEqual({ title: "Ask us", introduction: body });
    });
  },
);
