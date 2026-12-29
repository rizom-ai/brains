import { describe, expect, it } from "bun:test";
import {
  RouteDefinitionSchema,
  type RouteDefinition,
} from "@brains/site-composition";
import { pageTexts, sectionOfText } from "../../src/lib/section-of-text";

/**
 * A site text is the copy of one section of one page, in one language: its
 * id is `route:section`, and `<tag>:route:section` in a language other than
 * the default (docs/plans/site-copy-in-the-brain.md).
 */
const routes: RouteDefinition[] = [
  RouteDefinitionSchema.parse({
    id: "contact",
    path: "/contact",
    title: "Contact",
    description: "",
    sections: [
      { id: "intro", template: "talk:intro", content: { text: "Hello" } },
      { id: "live", template: "talk:live", dataQuery: {} },
    ],
  }),
];

describe("the section a site text is the copy of", () => {
  it("is found by its id in the default language", () => {
    expect(sectionOfText(routes, ["en", "zh-TW"], "contact:intro")).toEqual({
      template: "talk:intro",
      language: "en",
      original: "contact:intro",
    });
  });

  it("is found by its id in another language, with the default language's text", () => {
    expect(
      sectionOfText(routes, ["en", "zh-TW"], "zh-tw:contact:intro"),
    ).toEqual({
      template: "talk:intro",
      language: "zh-TW",
      original: "contact:intro",
    });
  });

  it("is in no declared language on a site that declares none", () => {
    expect(sectionOfText(routes, undefined, "contact:intro")).toEqual({
      template: "talk:intro",
      original: "contact:intro",
    });
    expect(sectionOfText(routes, undefined, "zh-tw:contact:intro")).toBeNull();
  });

  it("is none for a section filled from data, or that no page has", () => {
    expect(sectionOfText(routes, ["en"], "contact:live")).toBeNull();
    expect(sectionOfText(routes, ["en"], "contact:outro")).toBeNull();
    expect(sectionOfText(routes, ["en"], "fr:contact:intro")).toBeNull();
  });
});

describe("the texts of a page in a language", () => {
  it("are its sections' text ids in order, in the default language or another", () => {
    expect(pageTexts(routes, ["en", "zh-TW"], "contact")).toEqual({
      language: "en",
      isDefault: true,
      texts: ["contact:intro"],
    });
    expect(pageTexts(routes, ["en", "zh-TW"], "zh-tw:contact")).toEqual({
      language: "zh-TW",
      isDefault: false,
      texts: ["zh-tw:contact:intro"],
    });
  });

  it("are none for a prefix that is no page", () => {
    expect(pageTexts(routes, ["en", "zh-TW"], "zh-tw")).toBeNull();
    expect(pageTexts(routes, ["en"], "fr:contact")).toBeNull();
  });
});
