import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Button } from "../src/Button";

describe("Button", () => {
  // The pale inverse ink read at 3.36:1 on a light accent such as rizom.ai's
  // brass or The Fourth's red, and a darker fill on hover dropped dark-mode
  // words to 2.8:1. Each theme names the ink for its accent and the hover
  // fill that keeps it readable.
  it("sets its words in the ink each theme names for its accent, at rest and on hover", () => {
    const markup = renderToStaticMarkup(<Button>Go</Button>);

    expect(markup).toContain("bg-brand hover:bg-brand-hover text-on-accent");
    expect(markup).not.toContain("text-theme-inverse");
    expect(markup).not.toContain("hover:bg-brand-dark");
  });
});
