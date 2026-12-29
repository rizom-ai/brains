import { describe, expect, it } from "bun:test";
import { siteThemeMode } from "../src/attachments/carousel-provider";

/** An entity service holding one site-info with the given theme mode. */
const siteWith = (themeMode?: string): Parameters<typeof siteThemeMode>[0] => ({
  listEntities: () =>
    Promise.resolve([
      {
        content: "",
        metadata: { title: "S", ...(themeMode && { themeMode }) },
      },
    ]),
});

describe("the theme a deck carousel is drawn in", () => {
  it("follows a site's fixed light or dark mode", async () => {
    expect(await siteThemeMode(siteWith("light"))).toBe("light");
    expect(await siteThemeMode(siteWith("dark"))).toBe("dark");
  });

  it("draws dark when the site follows its visitors, or states nothing", async () => {
    expect(await siteThemeMode(siteWith("system"))).toBe("dark");
    expect(await siteThemeMode(siteWith())).toBe("dark");
  });
});
