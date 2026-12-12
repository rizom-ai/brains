/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Window } from "happy-dom";
import {
  OperatorQuerySwitch,
  OperatorViewRenderer,
  operatorViewStylexCSS,
} from "@brains/operator-view-react";
import type { RuntimeStudioOperatorPanelBlock } from "@brains/sdk/internal/service-runtime";

type HappyDocument = Window["document"];

function render(
  block: Extract<RuntimeStudioOperatorPanelBlock, { type: "list" | "series" }>,
): HappyDocument {
  const html = renderToStaticMarkup(
    <OperatorViewRenderer
      data={{ view: { blocks: [block] } }}
      onAction={async () => undefined}
      onOpenEntity={() => undefined}
    />,
  );
  const window = new Window();
  window.document.head.innerHTML = `<style>${operatorViewStylexCSS}</style>`;
  window.document.body.innerHTML = html;
  return window.document;
}

test("ranked rows draw each count as a bar against the largest, and still open what they name", () => {
  const doc = render({
    type: "list",
    id: "most-read",
    empty: "Nothing read.",
    presentation: "ranked",
    items: [
      {
        id: "post:a",
        title: "Resilience Is Not Redundancy",
        count: 412,
        link: { kind: "entity", entityType: "post", id: "a" },
      },
      { id: "/about", title: "/about", count: 103 },
    ],
  });
  const rows = [...doc.querySelectorAll("[data-ranked-row]")];
  expect(rows).toHaveLength(2);
  expect(rows[0]?.querySelector("a, button")?.textContent).toBe(
    "Resilience Is Not Redundancy",
  );
  const widths = rows.map((row) =>
    row.querySelector("[data-ranked-bar]")?.getAttribute("style"),
  );
  expect(widths).toEqual(["width:100%", "width:25%"]);
  expect(rows[1]?.textContent).toContain("103");
});

test("ranked counts carry their unit, a percent sign written close", () => {
  const doc = render({
    type: "list",
    id: "referrers",
    empty: "No referrers.",
    presentation: "ranked",
    unit: "%",
    items: [{ id: "linkedin.com", title: "linkedin.com", count: 38 }],
  });
  expect(doc.querySelector("[data-ranked-row]")?.textContent).toContain("38%");
});

test("chips set short labels side by side, each with its count", () => {
  const doc = render({
    type: "list",
    id: "countries",
    empty: "No countries.",
    presentation: "chips",
    unit: "%",
    items: [
      { id: "NL", title: "Netherlands", count: 34 },
      { id: "more", title: "11 more" },
    ],
  });
  const chips = [...doc.querySelectorAll("[data-chip]")].map(
    (chip) => chip.textContent,
  );
  expect(chips).toEqual(["Netherlands 34%", "11 more"]);
});

test("a series marks its busiest point and names it on the axis", () => {
  const doc = render({
    type: "series",
    id: "daily",
    label: "Pageviews per day",
    unit: "pageviews",
    points: [
      { id: "2026-11-19", label: "19 Nov", value: 12 },
      { id: "2026-11-20", label: "20 Nov", value: 61 },
      { id: "2026-11-21", label: "21 Nov", value: 30 },
    ],
  });
  expect(
    doc.querySelector("[data-series-peak]")?.getAttribute("data-series-point"),
  ).toBe("2026-11-20");
  expect(doc.querySelector("[data-series-axis]")?.textContent).toContain(
    "Busiest: 20 Nov, 61 pageviews",
  );
});

test("the head switch offers each choice, the current one pressed", () => {
  const html = renderToStaticMarkup(
    <OperatorQuerySwitch
      control={{
        key: "days",
        label: "Period",
        value: "30",
        allLabel: "All",
        options: [
          { value: "7", label: "7 days" },
          { value: "30", label: "30 days" },
        ],
      }}
      query={{ days: "30" }}
      onQueryChange={() => undefined}
    />,
  );
  const window = new Window();
  window.document.body.innerHTML = html;
  const group = window.document.querySelector('[role="group"]');
  expect(group?.getAttribute("aria-label")).toBe("Period");
  const buttons = [...window.document.querySelectorAll("button")].map(
    (button) => [button.textContent, button.getAttribute("aria-pressed")],
  );
  expect(buttons).toEqual([
    ["7 days", "false"],
    ["30 days", "true"],
    ["All", "false"],
  ]);
});

test("a head switch can lead with its all choice, kept on one scrolling row", async () => {
  const window = new Window({ width: 390 });
  try {
    const doc = window.document;
    doc.head.innerHTML = `<style>${operatorViewStylexCSS}</style>`;
    doc.body.innerHTML = renderToStaticMarkup(
      <OperatorQuerySwitch
        control={{
          key: "lens",
          label: "Lens",
          allLabel: "All",
          allFirst: true,
          options: [
            { value: "investments", label: "Investments" },
            { value: "grants", label: "Grants & calls" },
            { value: "partners", label: "Partners & clients" },
          ],
        }}
        query={{}}
        onQueryChange={() => undefined}
      />,
    );
    const buttons = [...doc.querySelectorAll("button")];
    expect(buttons.map((button) => button.textContent)).toEqual([
      "All",
      "Investments",
      "Grants & calls",
      "Partners & clients",
    ]);
    expect(buttons[0]?.getAttribute("aria-pressed")).toBe("true");
    const group = doc.querySelector('[role="group"]');
    if (!group) throw new Error("No switch");
    // A phone keeps the choices on one row, scrolled sideways, never wrapped.
    expect(window.getComputedStyle(group).flexWrap).toBe("nowrap");
    expect(window.getComputedStyle(group).overflowX).toBe("auto");
    const last = buttons.at(-1);
    if (!last) throw new Error("No choices");
    expect(window.getComputedStyle(last).whiteSpace).toBe("nowrap");
  } finally {
    await window.happyDOM.abort();
  }
});
