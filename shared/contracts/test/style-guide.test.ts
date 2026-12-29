import { describe, expect, it } from "bun:test";
import {
  DEFAULT_STYLE_GUIDE,
  fetchStyleGuide,
  fetchVoiceGuidance,
  styleGuideFromRecord,
} from "../src";

const guideContent = `---
name: Test guide
voice:
  summary: Friendly
---
Write clearly.`;

describe("fetchStyleGuide", () => {
  it("returns the default style guide when no entity exists", async () => {
    const requests: unknown[] = [];
    const guide = await fetchStyleGuide({
      getEntityReadForm: () => "document",
      getEntity: (request) => {
        requests.push(request);
        return Promise.resolve(null);
      },
    });

    expect(guide).toEqual(DEFAULT_STYLE_GUIDE);
    expect(requests).toEqual([
      { entityType: "style-guide", id: "style-guide" },
    ]);
  });

  it("parses the stored style-guide entity", async () => {
    const guide = await fetchStyleGuide({
      getEntityReadForm: () => "document",
      getEntity: () =>
        Promise.resolve({ id: "style-guide", content: guideContent }),
    });

    expect(guide.name).toBe("Test guide");
    expect(guide.voice?.summary).toBe("Friendly");
    expect(guide.guidance).toBe("Write clearly.");
  });

  it("falls back to the default guide when the reader returns another entity", async () => {
    const guide = await fetchStyleGuide({
      getEntityReadForm: () => "document",
      getEntity: () =>
        Promise.resolve({ id: "sunset-image", content: "not a style guide" }),
    });

    expect(guide).toEqual(DEFAULT_STYLE_GUIDE);
  });
});

describe("fetchVoiceGuidance", () => {
  it("formats the fetched guide's voice facet with the shared body", async () => {
    const guidance = await fetchVoiceGuidance({
      getEntityReadForm: () => "document",
      getEntity: () =>
        Promise.resolve({ id: "style-guide", content: guideContent }),
    });

    expect(guidance).toBe("Voice: Friendly\nWrite clearly.");
  });

  it("returns empty guidance for the default guide", async () => {
    const guidance = await fetchVoiceGuidance({
      getEntityReadForm: () => "document",
      getEntity: () => Promise.resolve(null),
    });

    expect(guidance).toBe("");
  });
});

describe("styleGuideFromRecord", () => {
  it("reads a record whose content carries the frontmatter", () => {
    expect(
      styleGuideFromRecord({ content: guideContent, metadata: {} }, "document"),
    ).toEqual({
      name: "Test guide",
      voice: { summary: "Friendly" },
      guidance: "Write clearly.",
    });
  });

  it("reads a declared record, its frontmatter being its metadata", () => {
    expect(
      styleGuideFromRecord(
        {
          content: "Write clearly.",
          metadata: { name: "Test guide", voice: { summary: "Friendly" } },
        },
        "body",
      ),
    ).toEqual({
      name: "Test guide",
      voice: { summary: "Friendly" },
      guidance: "Write clearly.",
    });
  });

  it("is what fetchStyleGuide answers for a declared record", async () => {
    const guide = await fetchStyleGuide({
      getEntityReadForm: () => "body",
      getEntity: () =>
        Promise.resolve({
          id: "style-guide",
          content: "Write clearly.",
          metadata: { name: "Test guide" },
        }),
    });

    expect(guide).toEqual({ name: "Test guide", guidance: "Write clearly." });
  });
});
