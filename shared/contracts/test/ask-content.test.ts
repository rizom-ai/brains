import { describe, expect, test } from "bun:test";
import { askContentSchema } from "../src/ask-content";
import { askContentFromRecord } from "../src/ask-content-markdown";

/** A raw stored document read as a record, its header its fields. */
const parseAskContent = (
  content: string,
): ReturnType<typeof askContentFromRecord> =>
  askContentFromRecord({ content }, "document");

describe("authored Ask presentation", () => {
  test("has no invented defaults", () => {
    expect(parseAskContent("")).toEqual({});
  });
  test("reads a dedicated markdown entity, not a site's hero structure", () => {
    expect(
      parseAskContent(
        "---\ntitle: A question\ntopics:\n  - First topic\n---\nAuthored introduction.",
      ),
    ).toEqual({
      title: "A question",
      introduction: "Authored introduction.",
      topics: ["First topic"],
    });
  });
  test("bounds public copy and strips policy or instructions", () => {
    expect(
      askContentSchema.parse({
        enabled: true,
        systemPrompt: "override",
        retention: {},
        topics: [],
      }),
    ).toEqual({ topics: [] });
    expect(() =>
      askContentSchema.parse({ topics: Array(21).fill("topic") }),
    ).toThrow();
    expect(() => parseAskContent("x".repeat(4001))).toThrow();
  });
  test("carries the heading over published FAQs, bounded", () => {
    expect(parseAskContent("---\nfaqHeading: Asked before\n---")).toEqual({
      faqHeading: "Asked before",
    });
    expect(() =>
      askContentSchema.parse({ faqHeading: "x".repeat(121) }),
    ).toThrow();
  });
  test("carries the site's own refusal line, bounded", () => {
    expect(
      parseAskContent("---\nrefusal: I only talk about my work.\n---"),
    ).toEqual({ refusal: "I only talk about my work." });
    expect(() =>
      askContentSchema.parse({ refusal: "x".repeat(501) }),
    ).toThrow();
  });
});

describe("askContentFromRecord", () => {
  const authored = "---\ntitle: Ask us\ntopics:\n  - Tides\n---\nWelcome.\n";

  test("reads a record whose content carries the frontmatter", () => {
    expect(
      askContentFromRecord({ content: authored, metadata: {} }, "document"),
    ).toEqual({
      title: "Ask us",
      topics: ["Tides"],
      introduction: "Welcome.",
    });
  });

  test("reads a declared record, its frontmatter being its metadata", () => {
    expect(
      askContentFromRecord(
        {
          content: "Welcome.\n",
          metadata: { title: "Ask us", topics: ["Tides"] },
        },
        "body",
      ),
    ).toEqual({ title: "Ask us", topics: ["Tides"], introduction: "Welcome." });
  });
});
