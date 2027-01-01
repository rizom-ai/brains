/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { expect, it } from "bun:test";
import { Window } from "happy-dom";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readStudioStylesheet } from "../../test/ui-asset-fixture";
import { StudioApi } from "./api";
import { accountStyles } from "./studio-account.styles";
import { StudioApiProvider } from "./studio-api-context";
import { appearanceStyles } from "./studio-appearance.styles";
import StudioCapabilities from "./studio-capabilities";
import StudioConnections from "./studio-connections";
import StudioModels from "./studio-models";
import { sectionPageStyles } from "./studio-section-page.styles";

const stylesheet = await readStudioStylesheet();
const api = new StudioApi({
  basePath: "/studio",
  fetch: async (): Promise<Response> => Response.json({}),
});
const pages: [string, number, ReactElement][] = [
  ["Connections", 728, <StudioConnections types={[]} />],
  ["Models", 728, <StudioModels />],
  ["Capabilities", 728, <StudioCapabilities types={[]} />],
  [
    "Appearance",
    1080,
    <div
      {...stylex.props(accountStyles.connectionPage, appearanceStyles.page)}
    />,
  ],
];
const sides = [
  "marginLeft",
  "marginRight",
  "paddingTop",
  "paddingLeft",
  "paddingRight",
] as const;

// A page under a section starts where the section's own page does.
for (const [name, maxWidth, page] of pages)
  it.each([1440, 768, 390])(
    `starts ${name} at a section page's margins at %spx`,
    async (width) => {
      const window = new Window({ width });
      try {
        const { document } = window;
        document.head.innerHTML = `<style>${stylesheet}</style>`;
        document.body.innerHTML = renderToStaticMarkup(
          <StudioApiProvider api={api}>
            <div {...stylex.props(sectionPageStyles.page)} />
            {page}
          </StudioApiProvider>,
        );
        const [section, own] = document.body.children;
        if (!section || !own) throw new Error("Missing a page");
        const expected = window.getComputedStyle(section);
        const found = window.getComputedStyle(own);
        for (const side of sides) expect(found[side]).toBe(expected[side]);
        expect(found.maxWidth).toBe(`${maxWidth}px`);
      } finally {
        await window.happyDOM.close();
      }
    },
  );
