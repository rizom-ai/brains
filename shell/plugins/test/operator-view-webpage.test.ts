import { describe, expect, it } from "bun:test";
import { safeParseRuntimeStudioOperatorView } from "../src";

// A page shown as it renders, such as a site's preview beside its status.
function view(url: string): unknown {
  return {
    title: "Site",
    blocks: [
      {
        type: "webpage",
        id: "preview",
        title: "Preview of alex.example.com",
        url,
        caption: "preview.alex.example.com",
        tag: "Preview",
      },
    ],
  };
}

describe("the webpage block", () => {
  it("shows a web page by its address, with a caption and a tag", () => {
    expect(
      safeParseRuntimeStudioOperatorView(view("https://preview.example.com/"), {
        actions: [],
        permission: "trusted",
      }),
    ).toStrictEqual({
      success: true,
      data: {
        title: "Site",
        blocks: [
          {
            type: "webpage",
            id: "preview",
            title: "Preview of alex.example.com",
            url: "https://preview.example.com/",
            caption: "preview.alex.example.com",
            tag: "Preview",
          },
        ],
      },
    });
  });

  it("refuses anything but a web address", () => {
    for (const url of [
      "javascript:alert(1)",
      "data:text/html,<p>hi</p>",
      "/relative",
    ]) {
      expect(
        safeParseRuntimeStudioOperatorView(view(url), {
          actions: [],
          permission: "trusted",
        }).success,
      ).toBe(false);
    }
  });
});
