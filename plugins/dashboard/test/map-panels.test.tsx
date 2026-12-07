/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Window } from "happy-dom";
import { operatorViewStylexCSS } from "@brains/operator-view-react";
import { KnowledgeMapPanel } from "../src/render/knowledge-map";
import { ProximityMapPanel } from "../src/render/proximity-map";
import {
  KNOWLEDGE_CATEGORIES,
  PROXIMITY_CATEGORIES,
} from "../src/render/map-marks";
import type {
  CartesianMapBlock,
  RadialMapBlock,
} from "../src/render/public-card-data";

type HappyElement = NonNullable<
  ReturnType<Window["document"]["querySelector"]>
>;

const PAINT = `:root{--console-warn:rgb(200,140,40);--console-ok:rgb(40,140,80);--console-secondary:rgb(80,60,120);--console-text-faint:rgb(150,150,150);--console-text-dim:rgb(110,110,110);--console-text-muted:rgb(120,120,120)}`;

/** Opacity the element is seen at: its own times every group around it. */
function seenOpacity(window: Window, element: HappyElement): number {
  let opacity = 1;
  for (
    let node: HappyElement | null = element;
    node && node.tagName.toLowerCase() !== "svg";
    node = node.parentElement
  ) {
    const value = window.getComputedStyle(node).opacity;
    if (value !== "") opacity *= Number.parseFloat(value);
  }
  return opacity;
}

/** The compiled paint classes, without the map's own motion hooks. */
function compiledClasses(element: HappyElement): string[] {
  return [...element.classList]
    .filter((name) => !/^(knowledge|proximity)-/.test(name))
    .sort();
}

/** The legend's mark for a category must be the map's mark for it, drawn the same way. */
function expectLegendDrawsLikeMap(
  window: Window,
  categories: readonly { id: string; label: string }[],
): void {
  const doc = window.document;
  const map = doc.querySelector('svg[role="img"]');
  if (!map) throw Error("Missing map");
  const legend = doc.querySelector(".map-legend");
  if (!legend) throw Error("Missing legend");
  for (const category of categories) {
    const item = legend.querySelector(`[data-map-category="${category.id}"]`);
    if (!item) throw Error(`Missing legend entry for ${category.id}`);
    expect(item.textContent).toBe(category.label);
    const legendMarks = [
      ...item.querySelectorAll(`[data-map-mark="${category.id}"]`),
    ];
    const drawnMarks = [
      // The last drawn instance: the leading territory is highlighted on purpose.
      ...([...map.querySelectorAll(`[data-map-mark="${category.id}"]`)]
        .at(-1)
        ?.parentElement?.querySelectorAll(
          `:scope > [data-map-mark="${category.id}"]`,
        ) ?? []),
    ];
    expect(legendMarks.length).toBeGreaterThan(0);
    expect(legendMarks.length).toBe(drawnMarks.length);
    for (const [index, legendMark] of legendMarks.entries()) {
      const drawn = drawnMarks[index];
      if (!drawn) throw Error(`Missing drawn mark for ${category.id}`);
      expect(legendMark.tagName).toBe(drawn.tagName);
      expect(compiledClasses(legendMark)).toEqual(compiledClasses(drawn));
      const legendStyle = window.getComputedStyle(legendMark);
      const drawnStyle = window.getComputedStyle(drawn);
      for (const property of [
        "fill",
        "stroke",
        "stroke-width",
        "stroke-dasharray",
        "stroke-opacity",
      ])
        expect(legendStyle.getPropertyValue(property)).toBe(
          drawnStyle.getPropertyValue(property),
        );
      expect(seenOpacity(window, legendMark)).toBe(seenOpacity(window, drawn));
    }
  }
}

test("every knowledge category the map draws has a legend entry drawn with the same mark", async () => {
  const window = new Window();
  try {
    const doc = window.document;
    doc.head.innerHTML = `<style>${PAINT}${operatorViewStylexCSS}</style>`;
    const block: CartesianMapBlock = {
      ...cartesian(),
      points: ["published", "skill", "high-signal", "source"].map(
        (category, index) => ({
          id: `source-${index}`,
          label: `Source ${index}`,
          category,
          x: 0.3 + index * 0.1,
          y: 0.4,
          zoneId: "zone-2",
        }),
      ),
      zones: [
        {
          id: "zone-1",
          label: "Lead",
          x: 0.2,
          y: 0.2,
          memberIds: ["source-0", "source-1"],
        },
        {
          id: "zone-2",
          label: "Second",
          x: 0.8,
          y: 0.8,
          memberIds: ["source-2"],
        },
      ],
    };
    doc.body.innerHTML = renderToStaticMarkup(
      <KnowledgeMapPanel block={block} entityTotal={4} />,
    );
    expect(
      [...doc.querySelectorAll(".map-legend [data-map-category]")].map(
        (item) => item.textContent,
      ),
    ).toEqual(["Published", "Skill", "Reference", "Other", "Topic"]);
    expectLegendDrawsLikeMap(window, KNOWLEDGE_CATEGORIES);
  } finally {
    await window.happyDOM.close();
  }
});

test("knowledge legend: high signal is the hollow ring and background the small faint dot the map draws", async () => {
  const window = new Window();
  try {
    const doc = window.document;
    doc.head.innerHTML = `<style>${PAINT}${operatorViewStylexCSS}</style>`;
    doc.body.innerHTML = renderToStaticMarkup(
      <KnowledgeMapPanel block={cartesian()} entityTotal={2} />,
    );
    const mark = (id: string): HappyElement => {
      const found = doc.querySelector(
        `.map-legend [data-map-category="${id}"] [data-map-mark="${id}"]`,
      );
      if (!found) throw Error(`Missing legend mark for ${id}`);
      return found;
    };
    const highSignal = window.getComputedStyle(mark("high-signal"));
    expect(highSignal.getPropertyValue("fill")).toBe("none");
    expect(highSignal.getPropertyValue("stroke")).toBe("rgb(110,110,110)");
    const background = window.getComputedStyle(mark("background"));
    expect(background.getPropertyValue("fill")).toBe("rgb(150,150,150)");
    expect(background.getPropertyValue("stroke")).not.toBe("rgb(150,150,150)");
    // Size class follows the map: published > skill > high signal > background.
    expect(
      ["published", "skill", "high-signal", "background"].map((id) =>
        Number(mark(id).getAttribute("r")),
      ),
    ).toEqual([3.1, 2.7, 2.2, 1.7]);
    expect(
      window.getComputedStyle(mark("published")).getPropertyValue("fill"),
    ).toBe("rgb(200,140,40)");
    expect(
      window.getComputedStyle(mark("skill")).getPropertyValue("fill"),
    ).toBe("rgb(40,140,80)");
  } finally {
    await window.happyDOM.close();
  }
});

test("legend labels and marks come from the drawn categories, never from producer label text", () => {
  const block: CartesianMapBlock = {
    ...cartesian(),
    legend: [
      { label: "Published topic skills", tone: "warn" },
      { label: "High signal", tone: "warn" },
    ],
  };
  const html = renderToStaticMarkup(
    <KnowledgeMapPanel block={block} entityTotal={2} />,
  );
  expect(html).not.toContain("Published topic skills");
  const legend = html.slice(html.indexOf('aria-label="Knowledge map legend"'));
  expect(legend).toContain('data-map-category="high-signal"');
  expect(legend).not.toContain("data-map-marker");
  expect(legend).not.toContain("data-tone");
  expect(KNOWLEDGE_CATEGORIES.map((category) => category.id)).toEqual([
    "published",
    "skill",
    "high-signal",
    "background",
    "zone",
  ]);
});

function radial(points: RadialMapBlock["points"]): RadialMapBlock {
  return {
    type: "spatial",
    layout: "radial",
    id: "network",
    label: "Network",
    description: "Network description",
    centerKind: "identity",
    centerLabel: "Self",
    strata: [],
    points,
    clusters: [{ id: "cluster-a", label: "A", memberIds: ["a", "b"] }],
    legend: [
      { label: "Approved", tone: "good" },
      { label: "Discovered", tone: "warn" },
      { label: "Seen through a peer", tone: "warn" },
    ],
  };
}

function peer(
  id: string,
  kind: string,
  status: string,
  bearing: number,
): RadialMapBlock["points"][number] {
  return { id, label: id, kind, status, distance: 0.5, bearing };
}

test("every proximity category the map draws has a legend entry drawn with the same mark", async () => {
  const window = new Window();
  try {
    const doc = window.document;
    doc.head.innerHTML = `<style>${PAINT}${operatorViewStylexCSS}</style>`;
    doc.body.innerHTML = renderToStaticMarkup(
      <ProximityMapPanel
        block={radial([
          peer("a", "person", "approved", 0),
          peer("b", "person", "discovered", 60),
          peer("c", "sighting", "reported", 120),
          peer("d", "person", "archived", 180),
          peer("e", "person", "future <state>", 240),
        ])}
      />,
    );
    expect(
      [...doc.querySelectorAll(".map-legend [data-map-category]")].map(
        (item) => item.textContent,
      ),
    ).toEqual([
      "Approved",
      "Pending review",
      "Seen through a peer",
      "Archived",
      "Other agents",
      "Group",
    ]);
    expectLegendDrawsLikeMap(window, PROXIMITY_CATEGORIES);
  } finally {
    await window.happyDOM.close();
  }
});

test("proximity legend: pending review is the secondary circle, a sighting the secondary diamond, archived dimmed", async () => {
  const window = new Window();
  try {
    const doc = window.document;
    doc.head.innerHTML = `<style>${PAINT}${operatorViewStylexCSS}</style>`;
    doc.body.innerHTML = renderToStaticMarkup(
      <ProximityMapPanel
        block={radial([peer("a", "person", "approved", 0)])}
      />,
    );
    const mark = (id: string): HappyElement => {
      const found = doc.querySelector(
        `.map-legend [data-map-category="${id}"] [data-map-mark="${id}"]`,
      );
      if (!found) throw Error(`Missing legend mark for ${id}`);
      return found;
    };
    const pending = mark("discovered");
    expect(pending.tagName.toLowerCase()).toBe("circle");
    expect(window.getComputedStyle(pending).getPropertyValue("fill")).toBe(
      "rgb(80,60,120)",
    );
    const sighting = mark("sighting");
    expect(sighting.tagName.toLowerCase()).toBe("path");
    expect(window.getComputedStyle(sighting).getPropertyValue("fill")).toBe(
      "rgb(80,60,120)",
    );
    expect(seenOpacity(window, mark("archived"))).toBe(0.25);
    expect(
      window.getComputedStyle(mark("approved")).getPropertyValue("fill"),
    ).toBe("rgb(200,140,40)");
    // A category no point falls into is only listed once something draws it.
    expect(doc.querySelector('[data-map-category="other"]')).toBeNull();
    expect(doc.body.textContent).not.toContain("Discovered");
  } finally {
    await window.happyDOM.close();
  }
});

function cartesian(): CartesianMapBlock {
  return {
    type: "spatial",
    layout: "cartesian",
    id: "map",
    legend: [],
    label: "Public map <script>",
    description: "Source description stays exact.",
    points: [
      {
        id: "source-a",
        label: "A",
        category: "published",
        x: 0.25,
        y: 0.4,
        zoneId: "zone-20",
      },
      {
        id: "source-b",
        label: "B",
        category: "skill",
        x: 0.3,
        y: 0.45,
        zoneId: "zone-20",
      },
    ],
    zones: Array.from({ length: 20 }, (_, index) => ({
      id: `zone-${index + 1}`,
      label: `Region ${String(index + 1).padStart(2, "0")}`,
      x: 0.5,
      y: 0.5,
      memberIds: Array.from(
        { length: index + 1 },
        (_, member) => `source-${member}`,
      ),
    })),
  };
}

test("knowledge point categories keep explicit paint, radii, and full unknown values", async () => {
  const cases = [
    { category: "published", radius: "3.1", paint: "rgb(200,140,40)" },
    { category: "skill", radius: "2.7", paint: "rgb(40,140,80)" },
    { category: "high-signal", radius: "2.2", paint: "none" },
    { category: "custom <category>", radius: "1.7", paint: "rgb(150,150,150)" },
  ];
  const window = new Window();
  try {
    const doc = window.document;
    doc.head.innerHTML = `<style>:root{--console-warn:rgb(200,140,40);--console-ok:rgb(40,140,80);--console-text-faint:rgb(150,150,150)}${operatorViewStylexCSS}</style>`;
    doc.body.innerHTML = renderToStaticMarkup(
      <KnowledgeMapPanel
        entityTotal={4}
        block={{
          ...cartesian(),
          zones: [],
          points: cases.map((item, index) => ({
            id: `source:${index}`,
            label: `Exact source ${index}`,
            category: item.category,
            x: 0.5,
            y: 0.5,
          })),
        }}
      />,
    );
    const points = doc.querySelectorAll(".knowledge-point");
    expect(points).toHaveLength(4);
    for (const [index, item] of cases.entries()) {
      const point = points[index],
        mark = point?.querySelector("circle");
      if (!point || !mark) throw Error("Missing source point");
      expect(point.querySelector("title")?.textContent).toBe(
        `Exact source ${index} · ${item.category}`,
      );
      expect(mark.getAttribute("r")).toBe(item.radius);
      expect(window.getComputedStyle(mark).getPropertyValue("fill")).toBe(
        item.paint,
      );
    }
    expect(doc.querySelector("script")).toBeNull();
  } finally {
    await window.happyDOM.close();
  }
});

test("map summaries keep full source totals, every territory is drawn, and the index and labels keep their limits", async () => {
  const window = new Window();
  try {
    window.document.body.innerHTML = renderToStaticMarkup(
      <KnowledgeMapPanel block={cartesian()} entityTotal={236} />,
    );
    const doc = window.document;
    expect(
      [...doc.querySelectorAll(".knowledge-atlas-summary dd")].map(
        (el) => el.textContent,
      ),
    ).toEqual(["2", "20"]);
    expect(doc.querySelector(".knowledge-atlas-summary dt")?.textContent).toBe(
      "of 236 public entries on the map",
    );
    expect(
      doc.querySelector('.knowledge-atlas-summary p[data-tone="good"]')
        ?.textContent,
    ).toBe("Current");
    expect(doc.querySelectorAll("[data-knowledge-zone]")).toHaveLength(20);
    expect(doc.querySelectorAll("[data-knowledge-zone-ref]")).toHaveLength(8);
    expect(doc.querySelectorAll(".knowledge-zone-label")).toHaveLength(7);
    expect(doc.querySelectorAll(".knowledge-point")).toHaveLength(2);
    expect(
      doc
        .querySelector('[aria-pressed="true"]')
        ?.getAttribute("data-knowledge-zone-ref"),
    ).toBe("zone-20");
    expect(
      doc.querySelector("[data-map-index-remainder]")?.textContent,
    ).toContain("12 more topics");
    expect(doc.querySelector("svg")?.getAttribute("viewBox")).toBe(
      "0 0 820 480",
    );
    expect(doc.querySelector("svg title")?.textContent).toBe(
      "Public map <script>",
    );
    expect(doc.querySelector("svg desc")?.textContent).toBe(
      "Source description stays exact.",
    );
    expect(doc.querySelector("script")).toBeNull();
    for (const anchor of doc.querySelectorAll(".knowledge-zone-anchor")) {
      expect(Number.isFinite(Number(anchor.getAttribute("cx")))).toBe(true);
      expect(Number.isFinite(Number(anchor.getAttribute("cy")))).toBe(true);
    }
  } finally {
    await window.happyDOM.abort();
  }
});

test("absent maps remain truthful empty states while a supplied empty projection remains current", async () => {
  const window = new Window();
  try {
    const doc = window.document;
    doc.body.innerHTML = renderToStaticMarkup(
      <>
        <KnowledgeMapPanel block={undefined} entityTotal={0} />
        <ProximityMapPanel block={undefined} />
      </>,
    );
    expect(doc.querySelectorAll(".map-empty")).toHaveLength(2);
    expect(doc.querySelectorAll('svg[role="img"]')).toHaveLength(0);
    // An empty map shows its message alone: no zeros, no legend.
    expect(doc.querySelector(".knowledge-atlas-summary")).toBeNull();
    expect(doc.querySelector('[aria-label="Knowledge map legend"]')).toBeNull();
    expect(doc.body.textContent).toContain(
      "fills in as this brain's public topics are indexed",
    );
    expect(doc.body.textContent).toContain("To connect one, add another brain");
    const block: CartesianMapBlock = { ...cartesian(), points: [], zones: [] };
    doc.body.innerHTML = renderToStaticMarkup(
      <KnowledgeMapPanel block={block} entityTotal={0} />,
    );
    expect(
      doc.querySelector('.knowledge-atlas-summary p[data-tone="good"]')
        ?.textContent,
    ).toBe("Current");
    expect(doc.querySelector('svg[role="img"]')).not.toBeNull();
    expect(doc.querySelector(".map-empty")).toBeNull();
  } finally {
    await window.happyDOM.abort();
  }
});

test("declarative proximity preserves geometry, statuses, descriptions, and active counts", async () => {
  const block: RadialMapBlock = {
    type: "spatial",
    layout: "radial",
    id: "network",
    legend: [],
    label: "Public network",
    description: "Exact network description",
    centerLabel: "Identity",
    centerKind: "identity",
    points: [
      {
        id: "active",
        label: "Active",
        kind: "person",
        status: "approved",
        distance: 0,
        bearing: 0,
      },
      {
        id: "archived",
        label: "Archived",
        kind: "person",
        status: "archived",
        distance: 1,
        bearing: 180,
      },
    ],
    strata: [{ id: "near", label: "Near", maxDistance: 0.5 }],
  };
  const window = new Window();
  try {
    const doc = window.document;
    doc.body.innerHTML = renderToStaticMarkup(
      <ProximityMapPanel block={block} />,
    );
    expect(doc.querySelector("svg")?.getAttribute("viewBox")).toBe(
      "0 0 980 560",
    );
    expect(doc.querySelector("svg desc")?.textContent).toBe(
      "Exact network description",
    );
    expect(doc.querySelectorAll("[data-proximity-status]")).toHaveLength(2);
    const active = doc.querySelector(
      '[data-proximity-status="approved"] .proximity-node-mark',
    );
    expect(active?.getAttribute("cx")).toBe("546");
    expect(active?.getAttribute("cy")).toBe("280");
    // The Network tab carries the count; the legend does not repeat it.
    expect(doc.querySelector(".map-live")).toBeNull();
  } finally {
    await window.happyDOM.abort();
  }
});

test("proximity paint keeps sighting precedence, archived state, and unknown source statuses", async () => {
  const cases = [
    {
      kind: "person",
      status: "approved",
      paint: "rgb(200,140,40)",
      shape: "circle",
      radius: "5.5",
      dimmed: false,
    },
    {
      kind: "person",
      status: "discovered",
      paint: "rgb(80,60,120)",
      shape: "circle",
      radius: "4.5",
      dimmed: false,
    },
    {
      kind: "person",
      status: "archived",
      paint: "rgb(120,120,120)",
      shape: "circle",
      radius: "4.5",
      dimmed: true,
    },
    {
      kind: "person",
      status: "future <state>",
      paint: "rgb(120,120,120)",
      shape: "circle",
      radius: "4.5",
      dimmed: false,
    },
    {
      kind: "sighting",
      status: "approved",
      paint: "rgb(80,60,120)",
      shape: "path",
      radius: null,
      dimmed: false,
    },
    {
      kind: "sighting",
      status: "archived",
      paint: "rgb(80,60,120)",
      shape: "path",
      radius: null,
      dimmed: false,
    },
  ];
  const window = new Window();
  try {
    const doc = window.document;
    doc.head.innerHTML = `<style>:root{--console-warn:rgb(200,140,40);--console-secondary:rgb(80,60,120);--console-text-muted:rgb(120,120,120)}${operatorViewStylexCSS}</style>`;
    doc.body.innerHTML = renderToStaticMarkup(
      <ProximityMapPanel
        block={{
          type: "spatial",
          layout: "radial",
          id: "network",
          label: "Network",
          description: "Network description",
          centerKind: "identity",
          centerLabel: "Self",
          strata: [],
          legend: [],
          points: cases.map((item, index) => ({
            id: `source:${index}`,
            label: `Exact peer ${index}`,
            kind: item.kind,
            status: item.status,
            tags: ["Exact tag <script>"],
            distance: 0.5,
            bearing: index * 30,
          })),
        }}
      />,
    );
    const nodes = doc.querySelectorAll(".proximity-node");
    expect(nodes).toHaveLength(cases.length);
    for (const [index, item] of cases.entries()) {
      const node = nodes[index],
        mark = node?.querySelector(".proximity-node-mark");
      if (!node || !mark) throw Error("Missing source node");
      expect(node.getAttribute("data-proximity-status")).toBe(item.status);
      expect(node.querySelector("title")?.textContent).toBe(
        `Exact peer ${index} · ${item.status} · Exact tag <script>`,
      );
      expect(mark.tagName.toLowerCase()).toBe(item.shape);
      expect(mark.getAttribute("r")).toBe(item.radius);
      expect(window.getComputedStyle(mark).getPropertyValue("fill")).toBe(
        item.paint,
      );
      expect(seenOpacity(window, mark)).toBe(item.dimmed ? 0.25 : 1);
    }
    expect(doc.querySelector("script")).toBeNull();
    expect(doc.querySelector(".map-live")).toBeNull();
  } finally {
    await window.happyDOM.close();
  }
});

test("registered network visualizations still own their rendering and source payload", () => {
  const html = renderToStaticMarkup(
    <ProximityMapPanel
      block={undefined}
      widget={{
        widget: {
          id: "network",
          pluginId: "agent-discovery",
          title: "Network",
          group: "network",
          section: "primary",
          priority: 1,
          rendererName: "DeclarativeOperatorWidget",
          visibility: "public",
        },
        data: { source: { exact: "payload" } },
        component: ({ data }) => (
          <div data-registered-map>{JSON.stringify(data)}</div>
        ),
      }}
    />,
  );
  expect(html).toContain("data-registered-map");
  expect(html).toContain("&quot;exact&quot;:&quot;payload&quot;");
  expect(html).not.toContain("proximity-map-field");
});

test("proximity map: an archived agent's mark is dimmed but its label is not", async () => {
  const window = new Window();
  try {
    const doc = window.document;
    doc.head.innerHTML = `<style>${PAINT}${operatorViewStylexCSS}</style>`;
    doc.body.innerHTML = renderToStaticMarkup(
      <ProximityMapPanel
        block={radial([
          peer("a", "person", "approved", 0),
          peer("d", "person", "archived", 180),
        ])}
      />,
    );
    const node = (status: string): HappyElement => {
      const found = doc.querySelector(
        `.proximity-node[data-proximity-status="${status}"]`,
      );
      if (!found) throw Error(`Missing ${status} node`);
      return found;
    };
    const label = (status: string): HappyElement => {
      const found = node(status).querySelector("text");
      if (!found) throw Error(`Missing ${status} label`);
      return found;
    };
    const mark = node("archived").querySelector('[data-map-mark="archived"]');
    if (!mark) throw Error("Missing archived mark");

    expect(seenOpacity(window, mark)).toBe(0.25);
    expect(seenOpacity(window, label("archived"))).toBe(1);
    expect(window.getComputedStyle(label("archived")).fontStyle).toBe("italic");
    expect(window.getComputedStyle(label("approved")).fontStyle).not.toBe(
      "italic",
    );
  } finally {
    await window.happyDOM.close();
  }
});

test("proximity map: ring names are drawn above the constellations and threads that cross them", () => {
  const html = renderToStaticMarkup(
    <ProximityMapPanel
      block={{
        ...radial([
          peer("a", "person", "approved", 0),
          peer("b", "person", "approved", 40),
        ]),
        strata: [{ id: "near", label: "Near", maxDistance: 0.5 }],
      }}
    />,
  );
  const center = html.indexOf('class="proximity-center"');
  const names = [...html.matchAll(/class="proximity-stratum-label[ "]/g)];
  expect(center).toBeGreaterThan(0);
  expect(names.length).toBeGreaterThan(0);
  for (const name of names) expect(name.index).toBeGreaterThan(center);
});

test("declarative proximity lists its agents in words, nearest first, and its pan takes focus", async () => {
  const block: RadialMapBlock = {
    ...radial([
      { ...peer("b", "team", "discovered", 40), distance: 0.6 },
      { ...peer("a", "person", "approved", 0), distance: 0.2 },
      { ...peer("old", "person", "archived", 90), distance: 0.4 },
      {
        ...peer("vale", "sighting", "reported", 120),
        distance: 0.5,
        relatedIds: ["a"],
      },
    ]),
    strata: [
      { id: "near", label: "Near", maxDistance: 0.33 },
      { id: "far", label: "Far", maxDistance: 1 },
    ],
  };
  const window = new Window();
  try {
    const doc = window.document;
    doc.body.innerHTML = renderToStaticMarkup(
      <ProximityMapPanel block={block} />,
    );
    const pan = doc.querySelector("[data-map-pan]");
    expect(pan?.getAttribute("data-map-pan-label")).toBe(
      "Connected agents map",
    );
    expect(pan?.hasAttribute("tabindex")).toBe(false);
    expect(
      doc.querySelector('[role="img"] [tabindex], [role="img"] a'),
    ).toBeNull();
    const list = doc.querySelector("details[data-map-list]");
    expect(list?.querySelector("summary")?.textContent).toBe(
      "List of agents (4)",
    );
    const items = [...doc.querySelectorAll("[data-map-list-item]")].map(
      (item) => item.textContent,
    );
    expect(items).toEqual([
      "aapproved·person·near·distance 0.20·A",
      "oldarchived·person·far·distance 0.40",
      "valesighting·far·distance 0.50·via a",
      "bpending review·team·far·distance 0.60·A",
    ]);
  } finally {
    await window.happyDOM.abort();
  }
});
