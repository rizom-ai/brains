import { describe, expect, it } from "bun:test";
import { STAGE_FONTS as LIBRARY_STAGE_FONTS } from "paperstage";
import {
  STAGE_FONTS,
  STAGE_FONT_FAMILIES,
  STAGE_FONT_SHEETS,
} from "../src/stage-fonts";

describe("a stage's typefaces, served by the site", () => {
  it("names every family the library sets a stage in", () => {
    expect(STAGE_FONT_FAMILIES["riso"]).toEqual([
      "Bricolage Grotesque",
      "Space Grotesk",
    ]);
    expect(Object.keys(STAGE_FONT_FAMILIES).sort()).toEqual(
      Object.keys(LIBRARY_STAGE_FONTS).sort(),
    );
  });

  it("gives each stage one stylesheet on the site, declaring its families' faces and no font host", () => {
    for (const stage of Object.keys(LIBRARY_STAGE_FONTS)) {
      const href = STAGE_FONTS[stage];
      expect(href).toBe(`/fonts/stage-${stage}.css`);
      const sheet = STAGE_FONT_SHEETS[href ?? ""] ?? "";
      for (const family of STAGE_FONT_FAMILIES[stage] ?? [])
        expect(sheet).toContain(`font-family: "${family}";`);
      expect(sheet).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    }
  });
});
