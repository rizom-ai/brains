import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { PresentationLayout } from "../src/PresentationLayout";

/** The slides of a deck's page, without the scripts the layout itself adds. */
function slides(markdown: string): string {
  const html = renderToStaticMarkup(<PresentationLayout markdown={markdown} />);
  const [, shown] =
    /<div class="slides">([\s\S]*?)<\/section><\/div><\/div>/.exec(html) ?? [
      undefined,
      undefined,
    ];
  if (shown === undefined) throw new Error("The deck rendered no slides");
  return shown;
}

const diagram = (...lines: string[]): string =>
  ["```mermaid", "graph TD", ...lines, "```"].join("\n");

describe("a diagram in a deck", () => {
  test("reaches the page as text, whatever it holds", () => {
    const html = slides(
      diagram(
        "A-->B",
        "</div><script>window.ran = true</script>",
        '<img src="x" onerror="window.ran = true">',
      ),
    );

    expect(html).toContain('<div class="mermaid">graph TD\nA--&gt;B\n');
    expect(html).toContain("&lt;script&gt;window.ran = true&lt;/script&gt;");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
  });

  test("reaches the page as text in a slide with columns", () => {
    const html = slides(
      [
        "Left",
        "<!-- .break -->",
        diagram("<script>window.ran = true</script>"),
      ].join("\n\n"),
    );

    expect(html).toContain('<div class="mermaid">graph TD\n&lt;script&gt;');
    expect(html).not.toContain("<script");
  });
});
