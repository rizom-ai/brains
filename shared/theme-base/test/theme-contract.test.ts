import { describe, expect, it } from "bun:test";
import { themeBaseCSS } from "../src";

const APP_COLOR_TOKENS = [
  "--color-bg-card",
  "--color-success",
  "--color-warning",
  "--color-error",
  "--color-on-accent",
  "--color-secondary-text",
  "--color-accent-text",
  "--color-brand-hover",
] as const;

function themeBlock(theme: "light" | "dark"): string {
  const match = themeBaseCSS.match(
    new RegExp(`\\[data-theme="${theme}"\\] \\{(?<body>[\\s\\S]*?)\\n  \\}`),
  );
  const body = match?.groups?.["body"];
  if (!body) throw new Error(`Missing ${theme} theme contract`);
  return body;
}

describe("app theme token contract", () => {
  it.each(["light", "dark"] as const)(
    "defines every app token under the %s theme",
    (theme) => {
      const block = themeBlock(theme);
      for (const token of APP_COLOR_TOKENS) {
        expect(block).toContain(`${token}: var(`);
      }
    },
  );

  // Print and media pages mark what deserves a second look and set a field
  // of graphic color; a theme with its own highlight or artwork names them.
  it("derives a highlight and an artwork field from the accent unless a theme says otherwise", () => {
    for (const theme of ["light", "dark"] as const) {
      const block = themeBlock(theme);
      expect(block).toContain(
        "--color-highlight: color-mix(in srgb, var(--color-accent) 24%, var(--color-bg))",
      );
      expect(block).toContain("--color-on-highlight: var(--color-text)");
      expect(block).toContain("--color-artwork: var(--color-accent)");
      expect(block).toContain("--color-on-artwork: var(--color-on-accent)");
    }
  });

  it("sets the secondary as text in the secondary itself unless a theme says otherwise", () => {
    for (const theme of ["light", "dark"] as const)
      expect(themeBlock(theme)).toContain(
        "--color-secondary-text: var(--color-secondary)",
      );
  });

  it("sets the accent as text in the accent itself unless a theme says otherwise", () => {
    for (const theme of ["light", "dark"] as const)
      expect(themeBlock(theme)).toContain(
        "--color-accent-text: var(--color-accent)",
      );
  });

  // A filled button darkens on hover where its words are pale (light mode)
  // and lightens where they are dark (dark mode), so they keep reading.
  it("moves a hovered brand fill away from its words", () => {
    expect(themeBlock("light")).toContain(
      "--color-brand-hover: var(--color-brand-dark)",
    );
    expect(themeBlock("dark")).toContain(
      "--color-brand-hover: var(--color-brand-light)",
    );
  });

  it("offers the ink on the accent and the hovered brand to utilities", () => {
    expect(themeBaseCSS).toContain(
      "--color-on-accent: var(--color-on-accent);",
    );
    expect(themeBaseCSS).toContain(
      "--color-brand-hover: var(--color-brand-hover);",
    );
  });

  it("offers the accent as text to utilities, and prose links take it", () => {
    expect(themeBaseCSS).toContain(
      "--color-accent-text: var(--color-accent-text);",
    );
    expect(themeBaseCSS).toContain(
      "--tw-prose-links: var(--color-accent-text);",
    );
  });

  it("derives status signals from the shared semantic status palette", () => {
    for (const theme of ["light", "dark"] as const) {
      const block = themeBlock(theme);
      expect(block).toContain(
        "--color-success: var(--color-status-success-text)",
      );
      expect(block).toContain(
        "--color-warning: var(--color-status-warning-text)",
      );
      expect(block).toContain("--color-error: var(--color-status-danger-text)");
    }
  });
});
