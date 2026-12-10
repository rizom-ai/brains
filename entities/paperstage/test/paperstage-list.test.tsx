import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { PaperstageList } from "../src/templates/paperstage-list";

interface Item {
  id: string;
  created: string;
  url?: string;
  metadata: {
    title: string;
    description: null;
    publishedAt: null;
    event: null;
  };
}

const item = (slug: string, title: string): Item => ({
  id: slug,
  created: "2026-12-09T00:00:00.000Z",
  url: `/paperstages/${slug}`,
  metadata: { title, description: null, publishedAt: null, event: null },
});

describe("the gallery of paperstages", () => {
  it("previews each paperstage as its own page, scaled down and out of reach", () => {
    const html = renderToStaticMarkup(
      PaperstageList({
        paperstage: [item("a-pitch", "A pitch"), item("a-lesson", "A lesson")],
      }),
    );
    expect(html).toContain('data-src="/paperstages/a-pitch"');
    expect(html).toContain('data-src="/paperstages/a-lesson"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('href="/paperstages/a-pitch"');
    expect(html).toContain("A pitch");
  });

  // A phone holds only so many live pages: six at once closed the tab on an
  // iPhone. A preview plays only while its card is in view.
  it("loads no preview until its card comes into view, and lets it go after", () => {
    const html = renderToStaticMarkup(
      PaperstageList({ paperstage: [item("a-pitch", "A pitch")] }),
    );
    expect(html).not.toMatch(/<iframe[^>]* src=/);
    expect(html).toContain("IntersectionObserver");
    expect(html).toContain("about:blank");
  });

  it("has no frame for a paperstage without a page", () => {
    const { url: _url, ...noPage } = item("x", "Nowhere");
    const html = renderToStaticMarkup(PaperstageList({ paperstage: [noPage] }));
    expect(html).not.toContain("<iframe");
    expect(html).toContain("Nowhere");
  });
});
