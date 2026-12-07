import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { parseStoryfold, renderStoryfold } from "storyfold";
import { StoryfoldDetail, storyfoldMetadataSchema } from "../src";

const BODY = `# Title

Opening line.

## Owned

<!-- .place: top-left keep id="files" -->

Rented.
`;

describe("the storyfold page in a brain", () => {
  it("renders the storyfold library's outline, in a wrapper that takes no box", () => {
    const props = {
      title: "Title",
      model: parseStoryfold(BODY),
      stage: "rizom",
      author: "Rizom",
    };
    const html = renderToStaticMarkup(StoryfoldDetail(props));
    expect(html).toBe(
      `<div style="display:contents">${renderStoryfold(props)}</div>`,
    );
    expect(html).toContain('data-stage="rizom"');
    expect(html).toContain('data-keep="" data-name="files"');
  });

  it("loads the typefaces of a stage that names them", () => {
    const riso = renderToStaticMarkup(
      StoryfoldDetail({
        title: "T",
        model: parseStoryfold(BODY),
        stage: "riso",
      }),
    );
    expect(riso).toContain(
      '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque',
    );
    const paper = renderToStaticMarkup(
      StoryfoldDetail({ title: "T", model: parseStoryfold(BODY) }),
    );
    expect(paper).not.toContain("fonts.googleapis.com");
  });

  it("shows a notice instead of a broken page when its data does not fit", () => {
    expect(renderToStaticMarkup(StoryfoldDetail({ title: "x" }))).toContain(
      "This storyfold could not be shown.",
    );
  });
});

describe("the storyfold frontmatter", () => {
  it("takes any well-formed stage name and drops none silently", () => {
    const base = { title: "T", slug: "t" };
    expect(
      storyfoldMetadataSchema.parse({ ...base, stage: "neon" }).stage,
    ).toBe("neon");
    expect(
      storyfoldMetadataSchema.safeParse({ ...base, stage: "Neon Lights" })
        .success,
    ).toBe(false);
  });
});
