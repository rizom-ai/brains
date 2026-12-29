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

describe("the accent as small words", () => {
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

  // A theme whose accent is too light for small words names a deeper one;
  // anywhere else the words keep the accent itself.
  test("takes the theme's accent text, else the accent", () => {
    expect(html).toContain(
      "--docs-accent-text: var(--color-accent-text, var(--docs-accent));",
    );
  });

  test("sets labels, links and hovered button words in it", () => {
    expect(docsClasses.label).toContain("text-[var(--docs-accent-text)]");
    expect(docsClasses.button).toContain(
      "hover:text-[var(--docs-accent-text)]",
    );
    expect(docsClasses.primaryButton).toContain(
      "hover:text-[var(--docs-accent-text)]",
    );
    expect(html).toMatch(
      /\.docs-article__body a \{\s*color: var\(--docs-accent-text\);/,
    );
  });

  test("keeps the accent itself for fills and rules", () => {
    expect(docsClasses.primaryButton).toContain("bg-[var(--docs-accent)]");
    expect(docsClasses.button).toContain("hover:border-[var(--docs-accent)]");
  });
});
