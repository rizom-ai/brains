/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Window } from "happy-dom";
import {
  OperatorMapIndex,
  OperatorMapIndexItem,
  OperatorMapLegend,
  OperatorMapLegendItem,
  OperatorMapLegendNote,
  OperatorMapList,
  operatorViewStylexCSS,
} from "@brains/operator-view-react";

for (const width of [1440, 768, 390]) {
  test(`compiled map index and legend use native state at ${width}px`, async () => {
    const window = new Window({ width });
    try {
      const doc = window.document;
      doc.head.innerHTML = `<style>:root{--console-secondary:rgb(80,60,120);--console-secondary-soft:rgb(230,220,240)}${operatorViewStylexCSS}</style>`;
      doc.body.innerHTML = renderToStaticMarkup(
        <>
          <OperatorMapIndex
            id="index"
            heading="Regions"
            description="Source-owned ordering"
            remainder="+ 12 smaller regions"
            note="Focus a region to inspect it."
          >
            <OperatorMapIndexItem
              id="first"
              rank="01"
              label="Full source <script> label"
              count={0}
              aria-pressed="true"
              data-source-id="exact:id"
            />
            <OperatorMapIndexItem
              id="second"
              rank="02"
              label="Another region"
              count={21}
              aria-pressed="false"
            />
          </OperatorMapIndex>
          <OperatorMapLegend aria-label="Map legend">
            <OperatorMapLegendItem label="Topics" data-map-category="zone">
              <circle r="5" />
            </OperatorMapLegendItem>
            <OperatorMapLegendItem
              label="Published"
              data-map-category="published"
            >
              <circle r="3" />
            </OperatorMapLegendItem>
            <OperatorMapLegendItem label="Sources" data-map-category="source">
              <path d="M 0 -4 L 4 0 L 0 4 L -4 0 Z" />
            </OperatorMapLegendItem>
            <OperatorMapLegendNote id="legend-note">
              21 sources · public scope
            </OperatorMapLegendNote>
          </OperatorMapLegend>
        </>,
      );
      const index = doc.getElementById("index"),
        first = doc.getElementById("first"),
        second = doc.getElementById("second"),
        note = doc.querySelector("[data-map-index-note]"),
        legendNote = doc.getElementById("legend-note");
      if (!index || !first || !second || !note || !legendNote)
        throw Error("Missing map details");
      expect(index.tagName).toBe("ASIDE");
      expect(index.querySelectorAll("ol > li > button")).toHaveLength(2);
      expect(first.getAttribute("type")).toBe("button");
      expect(first.getAttribute("data-source-id")).toBe("exact:id");
      expect(first.getAttribute("title")).toBe("Full source <script> label");
      expect(first.querySelector("strong")?.textContent).toBe(
        "Full source <script> label",
      );
      expect(first.querySelector("b")?.textContent).toBe("0");
      expect(window.getComputedStyle(first).minHeight).toBe(
        width <= 700 ? "44px" : "39px",
      );
      expect(window.getComputedStyle(first).borderLeftWidth).toBe("2px");
      expect(window.getComputedStyle(first).backgroundColor).toBe(
        "rgb(230, 220, 240)",
      );
      expect(window.getComputedStyle(second).backgroundColor).toBe(
        "transparent",
      );
      first.setAttribute("aria-pressed", "false");
      first.classList.add("is-active");
      second.setAttribute("aria-pressed", "true");
      expect(window.getComputedStyle(first).backgroundColor).toBe(
        "transparent",
      );
      expect(window.getComputedStyle(second).backgroundColor).toBe(
        "rgb(230, 220, 240)",
      );
      expect(window.getComputedStyle(index).display).toBe("flex");
      expect(window.getComputedStyle(note).position).not.toBe("absolute");
      expect(window.getComputedStyle(note).display).toBe(
        width <= 700 ? "none" : "block",
      );
      expect(
        index.querySelector("[data-map-index-remainder]")?.textContent,
      ).toBe("+ 12 smaller regions");
      const items = [...doc.querySelectorAll("[data-map-category]")];
      expect(items.map((el) => el.getAttribute("data-map-category"))).toEqual([
        "zone",
        "published",
        "source",
      ]);
      expect(items.map((el) => el.textContent)).toEqual([
        "Topics",
        "Published",
        "Sources",
      ]);
      for (const item of items) {
        const svg = item.querySelector(':scope > svg[aria-hidden="true"]');
        if (!svg) throw Error("Missing legend marker frame");
        expect(svg.getAttribute("viewBox")).toBe("-7 -7 14 14");
        expect(window.getComputedStyle(svg).width).toBe("14px");
        expect(window.getComputedStyle(svg).height).toBe("14px");
      }
      // The host's marks are drawn as given, not replaced by a stock glyph.
      expect(items[0]?.querySelector("svg circle")?.getAttribute("r")).toBe(
        "5",
      );
      expect(items[2]?.querySelector("svg path")?.getAttribute("d")).toBe(
        "M 0 -4 L 4 0 L 0 4 L -4 0 Z",
      );
      expect(window.getComputedStyle(legendNote).flexBasis).toBe(
        width <= 700 ? "100%" : "auto",
      );
      expect(
        doc.body.querySelector("script,style,[style],[rank],[count],[label]"),
      ).toBeNull();
    } finally {
      await window.happyDOM.abort();
    }
  });
}

test("legend items draw only the host's marks and never infer them from labels", () => {
  const html = renderToStaticMarkup(
    <OperatorMapLegendItem label="Approved skill topics <script>" />,
  );
  expect(html).toContain("&lt;script&gt;");
  expect(html).toMatch(/<svg[^>]*><\/svg>/);
  expect(html).not.toContain("data-tone");
  expect(html).not.toContain("data-map-marker");
});

test("map detail components render production SSR without a DOM or runtime compiler", () => {
  const entry = new URL("../dist/index.js", import.meta.url).pathname;
  const result = Bun.spawnSync(
    [
      process.execPath,
      "-e",
      `import {createElement as h} from 'react';import {renderToStaticMarkup} from 'react-dom/server';import * as ui from ${JSON.stringify(entry)};console.log(renderToStaticMarkup(h('main',{},h(ui.OperatorMapIndex,{heading:'Regions',description:'Source data',remainder:'+ 12 regions',note:'Exact note'},h(ui.OperatorMapIndexItem,{rank:'01',label:'Exact source label',count:0,'aria-pressed':'true'})),h(ui.OperatorMapLegend,{'aria-label':'Legend'},h(ui.OperatorMapLegendItem,{label:'Sources'},h('circle',{r:2})),h(ui.OperatorMapLegendNote,{},'Public scope')))));`,
    ],
    {
      cwd: new URL("../../../", import.meta.url).pathname,
      env: { ...process.env, NODE_ENV: "production" },
    },
  );
  expect(result.exitCode).toBe(0);
  const html = result.stdout.toString();
  expect(html).toContain('aria-pressed="true"');
  expect(html).toContain("Exact source label");
  expect(html).toContain("Exact note");
  expect(html).not.toContain("<style");
});

test("a map's text list is a closed disclosure naming every entry with its facts", async () => {
  const window = new Window({ width: 390 });
  try {
    const doc = window.document;
    doc.head.innerHTML = `<style>${operatorViewStylexCSS}</style>`;
    doc.body.innerHTML = renderToStaticMarkup(
      <OperatorMapList
        id="list"
        label="List of agents"
        entries={[
          {
            id: "a",
            name: "Field <script> notes",
            facts: ["approved", "team", "distance 0.12"],
          },
          { id: "b", name: "Margins", facts: ["sighting", "via Field notes"] },
        ]}
      />,
    );
    const list = doc.getElementById("list");
    if (!list) throw Error("Missing map list");
    expect(list.tagName).toBe("DETAILS");
    expect(list.hasAttribute("open")).toBe(false);
    expect(list.hasAttribute("data-map-list")).toBe(true);
    expect(list.querySelector(":scope > summary")?.textContent).toBe(
      "List of agents (2)",
    );
    const items = [...list.querySelectorAll("[data-map-list-item]")];
    expect(
      items.map(
        (item) => item.querySelector("[data-summary-heading]")?.textContent,
      ),
    ).toEqual(["Field <script> notes", "Margins"]);
    expect(items[0]?.textContent).toContain("approved");
    expect(items[0]?.textContent).toContain("distance 0.12");
    expect(items[1]?.textContent).toContain("via Field notes");
    expect(doc.querySelector("script")).toBeNull();
  } finally {
    await window.happyDOM.abort();
  }
});
