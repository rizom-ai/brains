/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { WritingArchive, writingSchema } from "../src/writing";

const post = (
  slug: string,
  title: string,
  publishedAt: string | null,
  url?: string,
): Record<string, unknown> => ({
  id: slug,
  entityType: "post",
  content: "---\ntitle: x\n---\nBody",
  created: "2025-01-01T00:00:00.000Z",
  metadata: { title, slug, status: "published", publishedAt },
  frontmatter: { title, excerpt: `Excerpt of ${title}` },
  ...(url ? { url } : {}),
});
const deck = (
  slug: string,
  title: string,
  publishedAt: string | undefined,
  description?: string,
): Record<string, unknown> => ({
  id: slug,
  entityType: "deck",
  content: "---\ntitle: x\n---\nSlides",
  created: "2024-06-01T00:00:00.000Z",
  metadata: { title, slug, status: "published" },
  frontmatter: {
    title,
    status: "published",
    ...(publishedAt ? { publishedAt } : {}),
    ...(description ? { description } : {}),
  },
  url: `/decks/${slug}`,
});

const reference = (
  slug: string,
  title: string,
  publishedAt: string,
  kicker: string | null,
): Record<string, unknown> => ({
  id: slug,
  title,
  summary: `Summary of ${title}`,
  author: "Yeehaa",
  url: `https://yeehaa.io/essays/${slug}`,
  publishedAt,
  kicker,
});

function headings(html: string): (string | undefined)[] {
  return [...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]);
}

function render(data: unknown): string {
  return renderToStaticMarkup(
    <WritingArchive {...writingSchema.parse(data)} />,
  );
}

describe("the Writing archive", () => {
  const data = {
    posts: [
      post(
        "play",
        "The Future of Work is Play",
        "2026-03-03T00:00:00.000Z",
        "/essays/play",
      ),
      post(
        "contracts",
        "Social contracts",
        "2025-11-20T00:00:00.000Z",
        "/essays/contracts",
      ),
    ],
    decks: [
      deck(
        "core",
        "Community, Collective, Core",
        "2026-04-14T00:00:00.000Z",
        "Core Principles of Rizom",
      ),
      deck("kickoff", "Kick Off 2025", undefined, "Outcome Based Working"),
    ],
  };

  test("keeps the entity fields the site builder links by", () => {
    const parsed = writingSchema.parse(data);
    expect(parsed.posts[0]).toMatchObject({
      entityType: "post",
      content: "---\ntitle: x\n---\nBody",
      metadata: { slug: "play" },
    });
  });

  test("puts essays and presentations on one thread, newest first", () => {
    const html = render(data);
    expect(headings(html)).toEqual([
      "Community, Collective, Core",
      "The Future of Work is Play",
      "Social contracts",
      "Kick Off 2025",
    ]);
  });

  test("links each whole entry with its source, date and excerpt available immediately", () => {
    const html = render(data);
    expect(html).toContain('<ol class="thread-list">');
    expect(html).not.toContain("animation-delay");
    expect(html).toContain(
      '<li class="piece piece--essay"><a href="/essays/play">',
    );
    expect(html).toContain(
      '<span>Essay</span><time dateTime="2026-03-03T00:00:00.000Z">3 March 2026</time>',
    );
    expect(html).toContain(
      "<h2>The Future of Work is Play</h2><p>Excerpt of The Future of Work is Play</p>",
    );
    expect(html).toContain(
      '<li class="piece piece--deck"><a href="/decks/core">',
    );
    expect(html).toContain("<p>Core Principles of Rizom</p>");
    expect(html).toContain(
      '<span>Presentation</span><time dateTime="2024-06-01T00:00:00.000Z">1 June 2024</time>',
    );
  });

  test("is the Foundation's essays and presentations and its members' writing, on one thread", () => {
    const html = render({
      ...data,
      references: [
        reference(
          "scale",
          "Scale Without a Center",
          "2026-11-10T00:00:00.000Z",
          "New Institutions",
        ),
        reference("aside", "An Aside", "2025-12-01T00:00:00.000Z", null),
      ],
    });
    expect(headings(html)).toEqual([
      "Scale Without a Center",
      "Community, Collective, Core",
      "The Future of Work is Play",
      "An Aside",
      "Social contracts",
      "Kick Off 2025",
    ]);
    expect(html).toContain("<h1>Writing</h1>");
    expect(html).toContain(
      'value="member"/>Members&#x27; writing <span>2</span>',
    );
  });

  test("marks a member's piece with its author and series, and leads to it on the author's own site", () => {
    const html = render({
      references: [
        reference(
          "scale",
          "Scale Without a Center",
          "2026-11-10T00:00:00.000Z",
          "New Institutions",
        ),
        reference("aside", "An Aside", "2025-12-01T00:00:00.000Z", null),
      ],
    });
    expect(html).toContain(
      '<li class="piece piece--member"><a href="https://yeehaa.io/essays/scale"><div class="piece__source"><span>Yeehaa · New Institutions</span>',
    );
    // A piece outside a series names its author alone.
    expect(html).toContain(
      '<span>Yeehaa</span><time dateTime="2025-12-01T00:00:00.000Z">1 December 2025</time>',
    );
    expect(html).toContain('class="piece__arrow">↗</span>');
    expect(html).not.toContain("<fieldset");
  });

  test("filters by kind without script, starting on everything", () => {
    const html = render(data);
    expect(html).toContain(
      '<fieldset class="archive__filter"><legend>Show</legend>',
    );
    expect(html).toContain(
      '<label><input type="radio" name="show" checked="" value="all"/>Everything <span>4</span></label>',
    );
    expect(html).toContain(
      '<label><input type="radio" name="show" value="essay"/>Essays <span>2</span></label>',
    );
    expect(html).toContain(
      '<label><input type="radio" name="show" value="deck"/>Presentations <span>2</span></label>',
    );
    expect(html).not.toContain('value="member"');
    expect(html).not.toContain("<script");
    expect(html).toContain('href="/styles/writing.css"');
  });

  test("a piece the builder has not linked yet still reads, and an empty archive says so", () => {
    const html = render({
      posts: [post("draft", "Unlinked", null)],
      decks: [],
    });
    expect(html).toContain('<li class="piece piece--essay"><div>');
    expect(html).toContain("<h2>Unlinked</h2>");
    expect(html).not.toContain("piece__arrow");
    expect(render({})).not.toContain("<fieldset");
    expect(render({})).toContain(
      '<p class="archive__empty">Nothing published yet.</p>',
    );
  });

  test("authored text is escaped", () => {
    const html = render({
      posts: [post("x", "<script>alert(1)</script>", null)],
    });
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
  });
});
