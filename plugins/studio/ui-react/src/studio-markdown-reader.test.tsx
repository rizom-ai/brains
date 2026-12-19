/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { StudioMarkdown } from "./studio-markdown";

function read(markdown: string): Window {
  const window = new Window();
  window.document.body.innerHTML = renderToStaticMarkup(
    <StudioMarkdown presentation="reader" documentTitle="Forecast">
      {markdown}
    </StudioMarkdown>,
  );
  return window;
}

test("a reader formats prose like the preview, without its repeated title", () => {
  const window = read(
    "# Forecast\n\n## Totals\n\n- **Rain** and *sun*\n\n> Quoted\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n```js\nconst x = 1;\n```",
  );
  try {
    const body = window.document.body;
    expect(body.querySelector("h1")).toBeNull();
    expect(body.querySelector("h2")?.textContent).toBe("Totals");
    expect(
      body.querySelector("li strong, li [data-streamdown=strong]"),
    ).not.toBeNull();
    expect(body.querySelector("em")?.textContent).toBe("sun");
    expect(body.querySelector("blockquote")?.textContent).toContain("Quoted");
    expect(body.querySelectorAll("td")).toHaveLength(2);
    expect(body.querySelector("code")?.textContent).toContain("const x = 1;");
  } finally {
    window.close();
  }
});

test("a reader shows image alt text, wikilink labels and link addresses, never raw HTML", () => {
  const window = read(
    "![Rainfall chart](/x.png) ![](entity://image/secret)\n\n[[note/plan|The plan]] and [[other]]\n\n[Site](https://example.com/a) and [inside](/tools/studio/x)\n\n<img src='/secret'> <script>alert(1)</script>",
  );
  try {
    const body = window.document.body;
    expect(body.querySelector("img, script, iframe")).toBeNull();
    expect(body.textContent).toContain("Rainfall chart");
    expect(body.textContent).toContain("The plan");
    expect(body.textContent).toContain("other");
    expect(body.textContent).not.toContain("[[");
    const links = [...body.querySelectorAll("a")];
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "https://example.com/a",
    ]);
    expect(links[0]?.getAttribute("target")).toBe("_blank");
    expect(links[0]?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(links[0]?.textContent).toContain("example.com/a");
    expect(body.textContent).toContain("inside");
  } finally {
    window.close();
  }
});
