import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { WebpageBlock } from "./operator-webpage";

// A web page shown as it renders: a picture of the page, opened by its link.
describe("the webpage block", () => {
  const html = renderToStaticMarkup(
    createElement(WebpageBlock, {
      block: {
        type: "webpage",
        title: "Preview of alex.example.com",
        url: "https://preview.example.com/",
        caption: "preview.alex.example.com",
        tag: "Preview",
      },
    }),
  );

  it("frames the page with its caption and tag", () => {
    expect(html).toContain("preview.alex.example.com");
    expect(html).toContain(">Preview<");
    expect(html).toContain('src="https://preview.example.com/"');
    expect(html).toContain('title="Preview of alex.example.com"');
  });

  it("keeps the preview origin for protected assets without allowing scripts", () => {
    expect(html).toContain('sandbox="allow-same-origin"');
  });

  it("stays out of the tab order and sends no referrer", () => {
    expect(html).toContain('referrerPolicy="no-referrer"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('loading="lazy"');
  });
});
