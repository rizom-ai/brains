import { describe, expect, it } from "bun:test";
import {
  layoutCopyIn,
  layoutCopyPage,
  layoutCopyPages,
} from "../../src/lib/layout-copy";
import { pageTexts, sectionOfText } from "../../src/lib/section-of-text";

/**
 * The layout's own words are one text per language, kept as the section of
 * a page no one visits (docs/plans/site-copy-in-the-brain.md).
 */
const copy = {
  template: "chrome:words",
  content: { menu: "Menu" },
  translations: { "zh-TW": { menu: "選單" } },
};
const languages = ["en", "zh-TW"];

describe("the layout's own words", () => {
  it("start from their default words in each language that has them", () => {
    expect(
      layoutCopyPages(copy, languages).map((page) => [
        page.id,
        page.sections[0]?.content,
      ]),
    ).toEqual([
      ["layout", { menu: "Menu" }],
      ["zh-tw:layout", { menu: "選單" }],
    ]);
    expect(layoutCopyPages(undefined, languages)).toEqual([]);
  });

  it("are read in a page's language", () => {
    expect(layoutCopyIn(copy, languages, "zh-TW")?.id).toBe("zh-tw:layout");
    expect(layoutCopyIn(copy, languages, "en")?.id).toBe("layout");
    expect(
      layoutCopyIn({ ...copy, translations: {} }, languages, "zh-TW")?.id,
    ).toBe("zh-tw:layout");
  });

  it("are found by Studio and counted as one text per language", () => {
    const pages = layoutCopyPage(copy);
    expect(sectionOfText(pages, languages, "zh-tw:layout:copy")).toEqual({
      template: "chrome:words",
      language: "zh-TW",
      original: "layout:copy",
    });
    expect(pageTexts(pages, languages, "zh-tw:layout")?.texts).toEqual([
      "zh-tw:layout:copy",
    ]);
  });
});
