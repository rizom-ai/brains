import { describe, expect, test } from "bun:test";
import { listCanonicalAtprotoLexicons } from "@brains/atproto-contracts";
import { RIZOM_BRAND_ASSETS } from "@brains/brand-rizom";
import * as pkg from "../src";
import { rizomAiSite } from "../src/site";
import { brainOrganism } from "../src/story/brain-organism";
import { storyRuntimeScript } from "../src/story/runtime";

describe("rizom.ai's static files", () => {
  test("serves the shared identity masters without replacing the story runtime", () => {
    expect(rizomAiSite.staticAssets?.["/favicon.svg"]).toBe(
      RIZOM_BRAND_ASSETS.favicon,
    );
    expect(rizomAiSite.staticAssets?.["/brand/wordmark.svg"]).toBe(
      RIZOM_BRAND_ASSETS.wordmark,
    );
    expect(rizomAiSite.staticAssets?.["/brand/mark.svg"]).toBe(
      RIZOM_BRAND_ASSETS.mark,
    );
    expect(rizomAiSite.staticAssets?.["/story.js"]).toBe(storyRuntimeScript);
    expect(rizomAiSite.staticAssets?.["/platform.js"]).toBeUndefined();
    expect(rizomAiSite.staticAssets?.["/styles/platform.css"]).toBeUndefined();
  });
  test("the story stylesheet carries the homepage's drawing", () => {
    const css = rizomAiSite.staticAssets?.["/styles/story.css"] ?? "";
    expect(css).toContain(brainOrganism.css());
    expect(css).not.toContain("living-org");
  });

  test("rizom.ai serves the ATProto lexicons it is the authority for", () => {
    for (const lexicon of listCanonicalAtprotoLexicons()) {
      expect(
        rizomAiSite.staticAssets?.[`/atproto/lexicons/${lexicon.id}.json`],
      ).toBeDefined();
    }
  });
});

describe("what another Rizom site builds on", () => {
  test("the package exports the story page, the drawing builder and the site layout", () => {
    for (const name of [
      "StoryPage",
      "ReadingThread",
      "organism",
      "placed",
      "gathered",
      "ring",
      "scatter",
      "emphasize",
      "createSiteLayout",
      "ownColumns",
      "otherSiteColumns",
    ] as const) {
      expect(typeof pkg[name]).toBe("function");
    }
  });
});
