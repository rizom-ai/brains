import { describe, expect, it } from "bun:test";
import { createHTMLShell } from "../src/html-generator";

/** Runs the page's theme script against a stubbed browser and reports the theme it sets. */
function themeFor(
  mode: "light" | "dark" | "system",
  { prefersDark, stored }: { prefersDark: boolean; stored?: string },
): string | undefined {
  const html = createHTMLShell("<p>x</p>", undefined, "T", mode);
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!script) throw new Error("no theme script");
  const attributes = new Map<string, string>();
  const nothing = (): void => {};
  const document = {
    documentElement: {
      setAttribute: (name: string, value: string): void => {
        attributes.set(name, value);
      },
      getAttribute: (name: string): string | null =>
        attributes.get(name) ?? null,
    },
    addEventListener: nothing,
    getElementById: (): null => null,
    querySelectorAll: (): never[] => [],
  };
  const localStorage = {
    getItem: (key: string): string | null =>
      key === "theme" ? (stored ?? null) : null,
    setItem: nothing,
  };
  const window = {
    matchMedia: (
      query: string,
    ): { matches: boolean; addEventListener: () => void } => ({
      matches: query.includes("dark") ? prefersDark : !prefersDark,
      addEventListener: nothing,
    }),
    addEventListener: nothing,
  };
  new Function("document", "localStorage", "window", "matchMedia", script)(
    document,
    localStorage,
    window,
    window.matchMedia,
  );
  return attributes.get("data-theme");
}

describe("the site's theme mode", () => {
  it("follows the visitor's light or dark preference when the mode is system", () => {
    expect(themeFor("system", { prefersDark: true })).toBe("dark");
    expect(themeFor("system", { prefersDark: false })).toBe("light");
  });

  it("keeps a theme the visitor chose with the switch", () => {
    expect(themeFor("system", { prefersDark: true, stored: "light" })).toBe(
      "light",
    );
  });

  it("holds a fixed light or dark mode whatever the visitor prefers", () => {
    expect(themeFor("light", { prefersDark: true })).toBe("light");
    expect(themeFor("dark", { prefersDark: false })).toBe("dark");
  });

  it("always states a theme in the markup, dark until the script settles it", () => {
    expect(createHTMLShell("<p>x</p>", undefined, "T", "system")).toMatch(
      /<html[^>]*data-theme="dark"/,
    );
    expect(createHTMLShell("<p>x</p>", undefined, "T", "light")).toMatch(
      /<html[^>]*data-theme="light"/,
    );
  });
});
