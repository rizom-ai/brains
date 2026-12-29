import { describe, expect, it } from "bun:test";
import {
  absoluteAddresses,
  createFeedMarkdownRenderer,
} from "../src/lib/feed-markdown";

describe("a body as a feed carries it", () => {
  const render = createFeedMarkdownRenderer({
    links: { "post/notes": "/posts/notes-from-the-rhizome" },
    images: {},
    siteUrl: "https://site.example/",
  });

  it("is HTML, its links to entries resolved and every address absolute", () => {
    const html = render(
      "## Rules\n\nSee [[post/notes|the notes]], [[note/draft|a draft]], [home](/) and [elsewhere](https://other.example/x).",
    );
    expect(html).toContain("<h2>Rules</h2>");
    expect(html).toContain(
      '<a href="https://site.example/posts/notes-from-the-rhizome">the notes</a>',
    );
    // No page, no link: its words.
    expect(html).toContain(", a draft, ");
    expect(html).toContain('<a href="https://site.example/">home</a>');
    expect(html).toContain('<a href="https://other.example/x">elsewhere</a>');
    expect(html).not.toContain("[[");
  });

  it("makes each image candidate absolute, and leaves other addresses", () => {
    expect(
      absoluteAddresses(
        '<img src="/images/a.webp" srcset="/images/a-640.webp 640w, /images/a-1280.webp 1280w"><a href="#top">top</a><a href="//cdn.example/x">x</a><a href="mailto:a@b.c">m</a>',
        "https://site.example",
      ),
    ).toBe(
      '<img src="https://site.example/images/a.webp" srcset="https://site.example/images/a-640.webp 640w, https://site.example/images/a-1280.webp 1280w"><a href="#top">top</a><a href="//cdn.example/x">x</a><a href="mailto:a@b.c">m</a>',
    );
  });
});
