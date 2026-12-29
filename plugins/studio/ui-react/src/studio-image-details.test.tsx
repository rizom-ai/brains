import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StudioImageDetails } from "./studio-image-details";

describe("an image's details", () => {
  it("fold under the preview inside an entry, so they never read as the entry's", () => {
    const tucked = renderToStaticMarkup(
      createElement(StudioImageDetails, { imageId: "cover", tucked: true }),
    );
    expect(tucked).toContain("<details");
    expect(tucked).toContain("Image title and alt text");
    const open = renderToStaticMarkup(
      createElement(StudioImageDetails, { imageId: "cover" }),
    );
    expect(open).not.toContain("<details");
    expect(open).toContain("Title");
  });
});
