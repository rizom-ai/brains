import { describe, expect, it } from "bun:test";
import { createTestEntity } from "@brains/entity-service/test";
import { BODY_OPENING_BLOCK_CASES } from "@brains/test-utils";
import { parseDeckData } from "../src/datasources/parse-helpers";
import type { DeckEntity } from "../src/schemas/deck";
import { defaultDeckMetadata } from "./fixtures/deck-entities";

/**
 * A deck read in the body form: its content is its slides, whatever they
 * open with, and its fields are its metadata.
 */
const CASES: [string, string][] = [
  ...BODY_OPENING_BLOCK_CASES,
  // A deck that opens with a slide break: the first slide holds only its
  // heading, which YAML reads as a comment.
  [
    "a slide break above a first slide holding only its heading",
    "---\n# Intro\n---\n\n## The second slide",
  ],
];

describe.each(CASES)("a deck whose slides open with %s", (_name, body) => {
  it("is the slides a site reads, every one of them", () => {
    const deck = createTestEntity<DeckEntity>("deck", {
      content: body,
      metadata: defaultDeckMetadata,
    });
    const shown = parseDeckData(deck);
    expect(shown.body).toBe(body);
    expect(shown.frontmatter).toEqual({
      title: "Test Deck",
      slug: "test-deck",
      status: "draft",
    });
  });
});
