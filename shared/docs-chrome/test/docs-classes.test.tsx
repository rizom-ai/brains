/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import { DocsPageShell, docsChromeSchema, docsClasses } from "../src";

describe("docs primary button", () => {
  // White reads at 2.1:1 on a bright accent such as rizom.ai's brass; the
  // theme names the ink that reads on its own accent.
  test("sets its words in the theme's ink for the accent", () => {
    expect(docsClasses.primaryButton).toContain("text-[var(--docs-on-accent)]");
    expect(docsClasses.primaryButton).not.toContain("text-white");
    const html = render(
      <DocsPageShell
        title="Docs"
        description="Handbook"
        chrome={docsChromeSchema.parse({
          brand: { label: "Docs", href: "/docs" },
          footer: { brand: { label: "Example", href: "https://example.com" } },
        })}
      >
        <p>Body</p>
      </DocsPageShell>,
    );
    expect(html).toContain(
      "--docs-on-accent: var(--color-on-accent, #ffffff);",
    );
  });
});
