import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { parsePaperstage, renderPaperstage } from "paperstage";
import { PaperstageDetail, paperstageMetadataSchema } from "../src";

const BODY = `# Title

Opening line.

## Owned

<!-- .place: top-left keep id="files" -->

Rented.
`;

describe("the paperstage page in a brain", () => {
  it("renders the paperstage library's outline, in a wrapper that takes no box", () => {
    const props = {
      title: "Title",
      model: parsePaperstage(BODY),
      stage: "rizom",
      author: "Rizom",
    };
    const html = renderToStaticMarkup(PaperstageDetail(props));
    expect(html).toBe(
      `<div style="display:contents">${renderPaperstage({ ...props, links: [{ label: "Home", href: "/" }] })}</div>`,
    );
    expect(html).toContain('data-stage="rizom"');
    expect(html).toContain('data-keep="" data-name="files"');
  });

  it("leads to its list, where the site lists paperstages, and home", () => {
    const html = renderToStaticMarkup(
      PaperstageDetail({
        title: "T",
        model: parsePaperstage(BODY),
        entry: { listUrl: "/talks", listLabel: "Talks" },
      }),
    );
    const links = /data-links="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(
      JSON.parse(links.replace(/&quot;/g, '"').replace(/&amp;/g, "&")),
    ).toEqual([
      { label: "All talks", href: "/talks" },
      { label: "Home", href: "/" },
    ]);
    // No list known, no list link.
    const bare = renderToStaticMarkup(
      PaperstageDetail({ title: "T", model: parsePaperstage(BODY) }),
    );
    expect(/data-links="([^"]*)"/.exec(bare)?.[1]).toContain("Home");
    expect(bare).not.toContain("All ");
  });

  it("gives the ways out its page names instead, none included", () => {
    const html = renderToStaticMarkup(
      PaperstageDetail({ title: "T", model: parsePaperstage(BODY), links: [] }),
    );
    expect(html).not.toContain("data-links");
  });

  it("offers Embed where its page says where it is embedded from", () => {
    const html = renderToStaticMarkup(
      PaperstageDetail({
        title: "T",
        model: parsePaperstage(BODY),
        embed: { frame: "/embed/t", source: "/embed/t.md" },
      }),
    );
    expect(html).toContain("data-embed=");
    expect(html).toContain("/embed/t.md");
  });

  it("plays a page that names no action, as the data source gives it", () => {
    const html = renderToStaticMarkup(
      PaperstageDetail({
        title: "T",
        model: parsePaperstage(BODY),
        action: null,
      }),
    );
    expect(html).toContain("data-paperstage");
    expect(html).not.toContain("could not be shown");
    expect(html).not.toContain("data-action");
  });

  it("gives the player the action its page names", () => {
    const html = renderToStaticMarkup(
      PaperstageDetail({
        title: "T",
        model: parsePaperstage(BODY),
        action: { label: "Make one", href: "/write" },
      }),
    );
    const action = /data-action="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(
      JSON.parse(action.replace(/&quot;/g, '"').replace(/&amp;/g, "&")),
    ).toEqual({ label: "Make one", href: "/write" });
  });

  it("loads the typefaces of a stage that names them", () => {
    const riso = renderToStaticMarkup(
      PaperstageDetail({
        title: "T",
        model: parsePaperstage(BODY),
        stage: "riso",
      }),
    );
    // From the site itself, its two families preloaded for the first screen.
    expect(riso).toContain(
      '<link rel="stylesheet" href="/fonts/stage-riso.css"/>',
    );
    expect(riso).toContain(
      '<link rel="preload" href="/fonts/bricolage-grotesque.woff2" as="font" type="font/woff2" crossorigin=""/>',
    );
    expect(riso).toContain('href="/fonts/space-grotesk.woff2"');
    expect(riso).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    const paper = renderToStaticMarkup(
      PaperstageDetail({ title: "T", model: parsePaperstage(BODY) }),
    );
    expect(paper).not.toContain("/fonts/");
  });

  it("plays a draft, which names no embed and no action, as the template gives them: null", () => {
    const page = renderToStaticMarkup(
      PaperstageDetail({
        title: "T",
        model: parsePaperstage(BODY),
        stage: null,
        paper: null,
        author: null,
        action: null,
        id: null,
        entry: null,
        embed: null,
        links: null,
      }),
    );
    expect(page).not.toContain("This paperstage could not be shown.");
    expect(page).toContain("ps-actor");
  });

  it("shows a notice instead of a broken page when its data does not fit", () => {
    expect(renderToStaticMarkup(PaperstageDetail({ title: "x" }))).toContain(
      "This paperstage could not be shown.",
    );
  });
});

describe("the paperstage frontmatter", () => {
  it("takes any well-formed stage name and drops none silently", () => {
    const base = { title: "T", slug: "t" };
    expect(
      paperstageMetadataSchema.parse({ ...base, stage: "neon" }).stage,
    ).toBe("neon");
    expect(
      paperstageMetadataSchema.safeParse({ ...base, stage: "Neon Lights" })
        .success,
    ).toBe(false);
  });
});

describe("the drawn cut-outs on a brain's paperstage page", () => {
  const WITH_PIECE = `# Title\n\n## Pines\n\n<!-- .actor: src="landscape-pines" alt="A stand of pines" place="bottom-left" -->\n\nText.\n`;

  it("shows a piece in its stage's inks, inline", () => {
    const html = renderToStaticMarkup(
      PaperstageDetail({
        title: "Title",
        model: parsePaperstage(WITH_PIECE),
        stage: "riso",
        images: {},
      }),
    );
    expect(html).toContain('src="data:image/svg+xml');
    expect(html).toContain("FF48B0");
  });

  it("keeps an image the brain resolved under the same id", () => {
    const html = renderToStaticMarkup(
      PaperstageDetail({
        title: "Title",
        model: parsePaperstage(WITH_PIECE),
        images: { "landscape-pines": "/images/my-pines.webp" },
      }),
    );
    expect(html).toContain('src="/images/my-pines.webp"');
  });
});

describe("the pictures' order of loading", () => {
  it("asks for the opening screen's pictures first and the rest after", () => {
    const html = renderToStaticMarkup(
      PaperstageDetail({
        title: "T",
        model: parsePaperstage(
          '# T\n\n<!-- .actor: src="sky" -->\n\nOpening.\n\n## Later\n\n<!-- .actor: src="moon" -->\n\nWords.\n',
        ),
        images: { sky: "/images/a-1280w.webp", moon: "/images/b-859w.webp" },
      }),
    );
    expect(html).toContain(
      '<img src="/images/a-1280w.webp" fetchpriority="high"',
    );
    expect(html).toContain(
      '<img src="/images/b-859w.webp" fetchpriority="low"',
    );
  });
});
