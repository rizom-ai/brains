import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { parseStoryfold } from "../src/parse";
import { StoryfoldDetail } from "../src/storyfold-detail";

const BODY = `# Title

Opening line.

## Owned

<!-- .screen: role="counter" heading="top-left" clear -->

<!-- .place: top-left -->

Rented.

<!-- .actor: id="head" src="head-cutout" alt="A [head]" place="bottom-right" size="m" -->
<!-- .actor: src="cutouts/lid.svg" on="head" place="top" size="full" enter="hinge" beat="1" -->
<!-- .actor: src="javascript:alert(1)" place="center" -->

<!-- .back -->

Owned.

### Underneath

Files.

<!-- .recall: owned -->
`;

/** The page's root element: its stage is stated there, if anywhere. */
const ROOT = /<div class="storyfold"[^>]*>/;
const rootOf = (page: string): string => ROOT.exec(page)?.[0] ?? "";

function render(props: unknown): string {
  return renderToStaticMarkup(StoryfoldDetail(props));
}

describe("the storyfold outline", () => {
  const html = render({
    title: "Title",
    model: parseStoryfold(BODY),
    images: { "head-cutout": "data:image/svg+xml;base64,PHN2Zy8+" },
  });

  it("renders every screen in order, each detail after its parent", () => {
    const ids = [
      ...html.matchAll(/<section class="([^"]+)" id="([^"]+)"/g),
    ].map(([, classes, id]) => `${id}:${classes}`);
    expect(ids).toEqual([
      "curtain:sf-screen sf-curtain",
      "owned:sf-screen",
      "owned--underneath:sf-screen sf-detail",
    ]);
    expect(html).toContain('data-parent="1"');
    expect(html).toContain('data-role="counter"');
    expect(html).toContain('data-clear=""');
  });

  it("gives a counter a front and a back face", () => {
    expect(html.match(/class="sf-face" data-face="front"/g)).toHaveLength(3);
    expect(html.match(/class="sf-face" data-face="back"/g)).toHaveLength(1);
  });

  it("groups text at its anchors and nests an actor on its parent", () => {
    expect(html).toContain('class="sf-anchor" data-place="top-left"');
    // An image entity's id shows the bytes the data source read for it.
    expect(html).toContain('src="data:image/svg+xml;base64,PHN2Zy8+"');
    const head = html.indexOf('data-place="bottom-right"');
    const lid = html.indexOf('src="cutouts/lid.svg"');
    expect(head).toBeGreaterThan(-1);
    expect(lid).toBeGreaterThan(head);
    expect(html).toContain('data-enter="hinge"');
    expect(html).toContain('data-beat="1"');
  });

  it("shows no actor whose src is not a path or URL, or an image it could not read", () => {
    expect(html).not.toContain("javascript:");
    const unread = render({
      title: "Title",
      model: parseStoryfold('## One\n\n<!-- .actor: src="missing-image" -->\n'),
    });
    expect(unread).not.toContain("<img");
  });

  it("hands the path to the script as JSON", () => {
    const path =
      /<script type="application\/json" class="sf-path">(.*?)<\/script>/.exec(
        html,
      )?.[1];
    expect(JSON.parse(path ?? "null")).toEqual([
      { screen: 0 },
      { screen: 1 },
      { screen: 1, recall: true },
    ]);
  });

  it("renders a notice instead of a broken page when its data does not fit", () => {
    expect(render({ title: "x" })).toContain(
      "This storyfold could not be shown.",
    );
  });

  it("dresses the page in the stage it states, any a site may define, or none", () => {
    expect(rootOf(html)).not.toContain("data-stage=");
    const night = render({
      title: "T",
      model: parseStoryfold(BODY),
      stage: "night",
    });
    expect(night).toContain('data-stage="night"');
    const theirs = render({
      title: "T",
      model: parseStoryfold(BODY),
      stage: "neon",
    });
    expect(theirs).toContain('data-stage="neon"');
    const malformed = render({
      title: "T",
      model: parseStoryfold(BODY),
      stage: "Neon Lights",
    });
    expect(rootOf(malformed)).not.toContain("data-stage=");
  });

  it("puts the backdrop behind the curtain only: ridges, none, or an image", () => {
    expect(html.match(/class="sf-ridge sf-ridge-/g)).toHaveLength(3);
    const curtain = html.indexOf('id="curtain"');
    const owned = html.indexOf('id="owned"');
    expect(html.indexOf('class="sf-ridge')).toBeGreaterThan(curtain);
    expect(html.indexOf('class="sf-ridge')).toBeLessThan(owned);
    const none = render({
      title: "T",
      model: parseStoryfold(BODY),
      backdrop: "none",
    });
    expect(none).not.toContain('class="sf-ridge');
    const image = render({
      title: "T",
      model: parseStoryfold(BODY),
      backdrop: "hills",
      images: { hills: "data:image/png;base64,AA==" },
    });
    expect(image).toContain(
      'class="sf-backdrop" src="data:image/png;base64,AA=="',
    );
    const unsafe = render({
      title: "T",
      model: parseStoryfold(BODY),
      backdrop: "javascript:x",
    });
    expect(unsafe).not.toContain('class="sf-backdrop');
  });

  it("states each layer's name, edge, keeping and removals for the script", () => {
    const page = render({
      title: "T",
      model: parseStoryfold(
        '## A\n<!-- .place: left keep id="files" from="top" -->\nFiles.\n<!-- .remove: old beat="1" -->\n',
      ),
    });
    expect(page).toContain(
      'data-beat="0" data-from="top" data-keep="" data-name="files"',
    );
    expect(page).toContain(
      'data-removes="[{&quot;name&quot;:&quot;old&quot;,&quot;beat&quot;:1}]"',
    );
  });

  it("names its storyfold for asking during a showing, and only when it has an id", () => {
    expect(html).not.toContain("data-storyfold-id");
    const named = render({
      title: "T",
      model: parseStoryfold(BODY),
      id: "owned",
    });
    expect(named).toContain('data-storyfold-id="owned"');
  });
});

describe("the Rizom theatre in the outline", () => {
  const GROVE = `# How a brain works

<!-- .screen: view="level" -->

<!-- .place: left -->

# How a brain works

It starts with one light.

## Roots

<!-- .screen: view="down" -->

<!-- .actor: id="roots" src="rhizome" alt="Roots" place="bottom" size="full" depth="back" keep -->

## A trunk

<!-- .actor: id="trunk" src="trunk" alt="A trunk" on="roots" place="bottom" size="s" keep -->
<!-- .thread: id="up" from="trunk" to="roots" straight beat="1" -->
`;
  const html = render({
    title: "How a brain works",
    model: parseStoryfold(GROVE),
    stage: "rizom",
    author: "Rizom",
  });

  it("states a thread's ends, and whether it is straight, for the script", () => {
    expect(html).toContain('class="sf-part sf-thread"');
    expect(html).toContain('data-ends="[&quot;trunk&quot;,&quot;roots&quot;]"');
    expect(html).toContain('data-straight=""');
    expect(html).toContain('data-name="up"');
  });

  it("states where each screen looks and how deep each part stands", () => {
    expect(html).toContain('data-view="level"');
    expect(html).toContain('data-view="down"');
    expect(html).toContain('data-depth="back"');
  });

  it("names a parent on an earlier screen, for the script to stand the child on it", () => {
    expect(html).toMatch(/class="sf-part sf-actor"[^>]*data-on="roots"/);
  });

  it("makes the curtain's words a title card under the storyfold's author", () => {
    expect(html).toContain("sf-title-card");
    expect(html).toContain('<div class="sf-body" data-maker="Rizom">');
  });

  it("puts the backdrop the storyfold names behind the curtain, whatever its stage", () => {
    expect(html).toContain('class="sf-ridge sf-ridge-1"');
    const none = render({
      title: "T",
      model: parseStoryfold(GROVE),
      stage: "rizom",
      backdrop: "none",
    });
    expect(none).not.toContain('class="sf-part sf-backdrop-layer"');
  });
});
