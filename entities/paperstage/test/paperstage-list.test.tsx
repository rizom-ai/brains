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
    publishedAt: string | null;
    event: string | null;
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

  it("starts a card's opening a screen before it comes into view, so none waits as a bare title", () => {
    const html = renderToStaticMarkup(
      PaperstageList({ paperstage: [item("a-pitch", "A pitch")] }),
    );
    expect(html).toContain('rootMargin: "100% 0px"');
  });

  it("names its date once: the occasion's own when it holds it, else in words", () => {
    const talk = item("agents", "Agents");
    const html = renderToStaticMarkup(
      PaperstageList({
        paperstage: [
          {
            ...talk,
            metadata: {
              ...talk.metadata,
              event: "Hub Hoi An, March 16, 2026",
              publishedAt: "2026-03-16T20:00:00.000Z",
            },
          },
          {
            ...item("lesson", "Lesson"),
            metadata: {
              ...item("lesson", "Lesson").metadata,
              publishedAt: "2026-12-09T00:00:00.000Z",
            },
          },
        ],
      }),
    );
    expect(html).toContain(
      '<p class="ps-gallery__meta">Hub Hoi An, March 16, 2026</p>',
    );
    expect(html).toContain('<p class="ps-gallery__meta">December 9, 2026</p>');
    expect(html).not.toContain("3/16/2026");
  });

  it("has a poster and no place for a frame for a paperstage without a page", () => {
    const { url: _url, ...noPage } = item("x", "Nowhere");
    const html = renderToStaticMarkup(PaperstageList({ paperstage: [noPage] }));
    expect(html).not.toContain("data-src");
    expect(html).toContain("Nowhere");
    expect(html).toContain('class="ps-poster"');
  });
});

describe("the gallery's cards", () => {
  const html = (): string =>
    renderToStaticMarkup(
      PaperstageList({ paperstage: [item("a-lesson", "A lesson")] }),
    );

  it("are cards: the poster over a caption, inside one hairline frame with the 14px corner", () => {
    expect(html()).toMatch(
      /<a class="ps-gallery__card" href="\/paperstages\/a-lesson"><div class="ps-gallery__preview"[^>]*>.*<\/div><div class="ps-gallery__cap"><h2 class="ps-gallery__title">A lesson<\/h2>/,
    );
    expect(html()).toMatch(
      /\.ps-gallery__card \{[^}]*border: 1px solid [^}]*border-radius: 14px;[^}]*overflow: hidden;/,
    );
  });

  it("caption in sans, without the poster's shadow", () => {
    expect(html()).toMatch(
      /\.ps-gallery__title \{[^}]*font-family: var\(--font-sans/,
    );
    expect(html()).not.toMatch(/\.ps-gallery__preview \{[^}]*box-shadow/);
  });
});
