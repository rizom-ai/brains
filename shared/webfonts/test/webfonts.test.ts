import { describe, expect, it } from "bun:test";
import themeCSS from "@rizom/theme-default";
import {
  WEBFACES,
  WEBFONTS_PATH,
  fontFaceCSS,
  fontPreloadHrefs,
  readWebfontFiles,
} from "../src";

const WOFF2 = "wOF2";
const decoded = (base64: string): string =>
  Buffer.from(base64, "base64").subarray(0, 4).toString("latin1");

describe("the brain's webfonts", () => {
  it("serves every face from its own file, under /fonts", async () => {
    const files = await readWebfontFiles();
    for (const face of WEBFACES) {
      const file = files[`${WEBFONTS_PATH}/${face.file}`];
      expect(file).toBeDefined();
      expect(decoded(file ?? "")).toBe(WOFF2);
    }
  });

  it("ships each family's license beside its files", async () => {
    const files = await readWebfontFiles();
    const slugs = new Set(
      WEBFACES.map((face) =>
        face.file.replace(/(-\d+)?(-italic)?\.woff2$/, ""),
      ),
    );
    for (const slug of slugs)
      expect(files[`${WEBFONTS_PATH}/licenses/${slug}.txt`]).toBeDefined();
  });

  it("declares a family's faces, swapping in once loaded, for the characters each file holds", () => {
    const css = fontFaceCSS(["Inter"]);
    expect(css).toContain('font-family: "Inter";');
    expect(css).toContain('src: url("/fonts/inter.woff2") format("woff2");');
    expect(css).toContain("font-display: swap;");
    expect(css).toMatch(/unicode-range: U\+20-7e/);
    expect(css).not.toContain("Barlow");
    expect(() => fontFaceCSS(["Comic Sans"])).toThrow("Comic Sans");
  });

  it("preloads a family's upright file once", () => {
    expect(fontPreloadHrefs(["Inter", "Barlow"])).toEqual([
      "/fonts/inter.woff2",
      "/fonts/barlow-400.woff2",
    ]);
  });

  it("covers the default theme's fonts, which it names by their file here and no font host", () => {
    expect(themeCSS).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    const named = [...themeCSS.matchAll(/url\("\/fonts\/([^"]+)"\)/g)].map(
      (match) => match[1],
    );
    expect(named.length).toBeGreaterThan(0);
    const served = new Set(WEBFACES.map((face) => face.file));
    for (const file of named) expect(served.has(file ?? "")).toBe(true);
  });
});
