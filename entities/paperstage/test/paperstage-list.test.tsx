import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { PHONE_QUERY } from "@brains/paperstage-format";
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
    stage?: string | null;
  };
}

const item = (slug: string, title: string, stage?: string): Item => ({
  id: slug,
  created: "2026-12-09T00:00:00.000Z",
  url: `/paperstages/${slug}`,
  metadata: {
    title,
    description: null,
    publishedAt: null,
    event: null,
    ...(stage !== undefined && { stage }),
  },
});

describe("the gallery of paperstages", () => {
  it("shows each paperstage as a poster of its opening, on its own stage", () => {
    const html = renderToStaticMarkup(
      PaperstageList({
        paperstage: [
          item("a-pitch", "A pitch", "night"),
          item("a-lesson", "A lesson"),
        ],
      }),
    );
    expect(html).toContain('class="ps-poster"');
    expect(html).toContain('data-stage="night"');
    expect(html).toContain('href="/paperstages/a-pitch"');
    expect(html).toContain("A pitch");
  });

  // A live page at a screen's size closed the tab on an iPhone, even two at
  // once: the page carries no frame at all, so a phone and a page without
  // script never load one.
  it("carries no frame, only where a wide screen may play one", () => {
    const html = renderToStaticMarkup(
      PaperstageList({
        paperstage: [item("a-pitch", "A pitch"), item("a-lesson", "A lesson")],
      }),
    );
    expect(html).not.toContain("<iframe");
    expect(html).toContain('data-src="/paperstages/a-pitch"');
    expect(html).toContain('data-src="/paperstages/a-lesson"');
  });

  it("plays the opening only on a wide screen with a pointer, while in view", () => {
    const html = renderToStaticMarkup(
      PaperstageList({ paperstage: [item("a-pitch", "A pitch")] }),
    );
    expect(html).toContain(JSON.stringify(PHONE_QUERY));
    expect(html).toContain("IntersectionObserver");
    expect(html).toContain("about:blank");
  });

  it("has a poster and no place for a frame for a paperstage without a page", () => {
    const { url: _url, ...noPage } = item("x", "Nowhere");
    const html = renderToStaticMarkup(PaperstageList({ paperstage: [noPage] }));
    expect(html).not.toContain("data-src");
    expect(html).toContain("Nowhere");
    expect(html).toContain('class="ps-poster"');
  });
});
