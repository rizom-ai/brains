import { describe, expect, it } from "bun:test";
import { safeParseRuntimeStudioOperatorView } from "../src";

function gallery(picture: unknown): unknown {
  return {
    blocks: [
      {
        type: "list",
        id: "pieces",
        empty: "Nothing yet.",
        presentation: "gallery",
        items: [{ id: "a", title: "A lighthouse", picture }],
      },
    ],
  };
}

const parse = (
  view: unknown,
): ReturnType<typeof safeParseRuntimeStudioOperatorView> =>
  safeParseRuntimeStudioOperatorView(view, {
    actions: [],
    permission: "admin",
  });

describe("a Studio list item's picture", () => {
  it("reaches the page with the item, in a gallery", () => {
    const picture = { src: "/paperstage/drawn/a.webp", alt: "A lighthouse" };
    const parsed = parse(gallery(picture));
    if (!parsed.success) throw new Error(JSON.stringify(parsed.issues));
    expect(parsed.data.blocks[0]).toMatchObject({
      type: "list",
      presentation: "gallery",
      items: [{ id: "a", title: "A lighthouse", picture }],
    });
  });

  it("is served by the brain itself, never from another address", () => {
    for (const src of [
      "https://tracker.example/pixel.png",
      "//tracker.example/pixel.png",
      "javascript:alert(1)",
      "data:image/png;base64,AAAA",
      "/a b.png",
      "",
    ]) {
      expect(parse(gallery({ src, alt: "A pixel" })).success).toBe(false);
    }
  });
});
