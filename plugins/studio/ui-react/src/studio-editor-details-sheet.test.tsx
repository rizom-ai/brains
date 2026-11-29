import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StudioEditorProperties } from "./studio-editor-content";

// On a phone the editor opens on the writing; Details is a sheet pulled up
// over it, with its own head and a way back down.
describe("the editor's Details on a phone", () => {
  const render = (sheet: boolean): string =>
    renderToStaticMarkup(
      createElement(StudioEditorProperties, {
        presentation: "split",
        reveal: false,
        sheet,
        onCloseSheet: (): void => {},
        children: createElement("p", null, "Fields"),
      }),
    );

  it("is a sheet with a heading and Done when pulled up", () => {
    const html = render(true);
    expect(html).toContain("data-studio-details-sheet");
    expect(html).toContain('aria-label="Details"');
    expect(html).toContain(">Details</h2>");
    expect(html).toContain(">Done</button>");
  });

  it("is the inspector's plain panel otherwise", () => {
    const html = render(false);
    expect(html).not.toContain("data-studio-details-sheet");
    expect(html).not.toContain(">Done</button>");
    expect(html).toContain("Fields");
  });
});
