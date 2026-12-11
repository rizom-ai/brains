import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  PAPERSTAGE_POSTER_CSS,
  PHONE_QUERY,
  PaperstagePoster,
} from "../src/poster";
import { PAPERSTAGE_STAGES } from "../src";

describe("a paperstage's poster", () => {
  it("shows its title on its stage's own colors", () => {
    const html = renderToStaticMarkup(
      <PaperstagePoster title="A pitch" stage="night" />,
    );
    expect(html).toContain("A pitch");
    expect(html).toContain('data-stage="night"');
    expect(html).toContain("#2b2118");
  });

  it("has a poster for every stage the format ships", () => {
    for (const stage of PAPERSTAGE_STAGES)
      expect(
        renderToStaticMarkup(<PaperstagePoster title="T" stage={stage} />),
      ).toContain(`data-stage="${stage}"`);
  });

  it("plays on paper when its stage is unknown or unstated", () => {
    const unknown = renderToStaticMarkup(
      <PaperstagePoster title="A pitch" stage="nowhere" />,
    );
    const none = renderToStaticMarkup(
      <PaperstagePoster title="A pitch" stage={null} />,
    );
    expect(unknown).toContain("#f1e3c6");
    expect(none).toContain("#f1e3c6");
  });

  // A phone draws it with no frame, filter or script: nothing in it may be heavy.
  it("is light: no frame, svg, filter or script", () => {
    const html = renderToStaticMarkup(
      <PaperstagePoster title="A pitch" stage="riso" />,
    );
    expect(html).not.toMatch(/<(iframe|svg|script|img)/);
    expect(PAPERSTAGE_POSTER_CSS).not.toMatch(/filter|backdrop/);
  });

  it("names a phone by its narrow screen or its touch", () => {
    expect(PHONE_QUERY).toContain("max-width");
    expect(PHONE_QUERY).toContain("pointer: coarse");
  });
});
