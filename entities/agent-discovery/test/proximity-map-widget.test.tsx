/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import {
  ProximityAgentList,
  ProximityMap,
  AgentProximityWidget,
  proximityMapWidgetStyles,
} from "../src/widgets/proximity-map";
import { proximityMapScript } from "../src/widgets/proximity-map-script";
import type { ProximityMapData } from "../src/lib/proximity-map-schema";
import { PROXIMITY_MAP_CATEGORIES } from "../src/widgets/proximity-map-marks";
import { proximityMapSiteStyles } from "../src/proximity-map";

test("proximity map owns its site styles", () => {
  expect(proximityMapWidgetStyles).toContain(".proximity-field");
  expect(proximityMapWidgetStyles).toContain("prefers-reduced-motion");
  expect(proximityMapWidgetStyles).toContain(
    "@container operator-panel (max-width: 700px)",
  );
  expect(proximityMapWidgetStyles).not.toContain("dashboard-card");
});

const data: ProximityMapData = {
  headingLevel: null,
  kicker: null,
  headingLead: null,
  headingAccent: null,
  lede: null,
  ctaLabel: null,
  ctaHref: null,
  center: { kind: "identity" },
  nodes: [
    {
      id: "alpha",
      slug: "alpha",
      name: "Alpha",
      kind: "person",
      status: "approved",
      tags: ["research"],
      distance: 0.25,
      bearing: 30,
    },
    {
      id: "beta",
      slug: "beta",
      name: "Beta",
      kind: "team",
      status: "discovered",
      tags: ["research"],
      distance: 0.5,
      bearing: 50,
    },
    {
      id: "old",
      slug: "old",
      name: "Old Agent",
      kind: "person",
      status: "archived",
      tags: [],
      distance: 0.45,
      bearing: 210,
    },
    {
      id: "gamma",
      slug: "gamma",
      name: "Gamma",
      kind: "organization",
      status: "approved",
      tags: ["design"],
      distance: 0.4,
      bearing: 140,
    },
  ],
  clusters: [
    {
      label: "research · 2",
      memberIds: ["alpha", "beta"],
      links: [{ sourceId: "alpha", targetId: "beta" }],
    },
  ],
  sightings: [
    {
      id: "vale",
      name: "Vale",
      viaIds: ["alpha", "gamma"],
      tags: ["research", "methods"],
      distance: 0.44,
      bearing: 120,
    },
  ],
  distanceRange: { min: 0.25, max: 0.5 },
  pendingCount: 1,
};

describe("Dashboard Ask network", () => {
  test("draws approved and pending Brains, leaving sightings and archives in the text list", () => {
    const html = render(<AgentProximityWidget data={data} />);
    expect(html).toBe(render(<AgentProximityWidget data={data} />));
    expect(html).toContain('class="proximity-count-number">2</span>');
    expect(html).toContain("1 pending review");
    expect(html).toContain('aria-label="Beta · Pending review"');
    expect(html).toContain('aria-label="Alpha · Approved"');
    expect(html.match(/data-route=/g)).toHaveLength(3);
    expect(html).not.toContain('data-route="old"');
    expect(html).not.toContain('data-route="vale"');
    expect(html.match(/data-map-list-item=/g)).toHaveLength(5);
    expect(html).toContain("via Alpha, Gamma");
  });
  test("does not invent a network while awaiting placements", () => {
    const html = render(
      <AgentProximityWidget
        data={{ ...data, nodes: [], clusters: [], sightings: [] }}
      />,
    );
    expect(html).toContain("No public Brains are mapped yet.");
    expect(html).toContain("1 awaiting placement");
    expect(html).not.toContain("net-art");
  });
});

describe("ProximityMap", () => {
  test("keeps exact invalid-data and empty/pending conditions with compiled paragraphs", () => {
    const invalid = render(<AgentProximityWidget data={{ invalid: true }} />);
    expect(invalid).toContain("Nothing to show yet.");
    expect(invalid).not.toContain('class="muted"');
    for (const kind of ["identity", "centroid"] as const)
      for (const pendingCount of [0, 17]) {
        const html = render(
          <ProximityMap
            data={{
              ...data,
              nodes: [],
              sightings: [],
              clusters: [],
              center: { kind },
              pendingCount,
            }}
          />,
        );
        expect(html).toContain("No connected agents yet.");
        expect(html.includes("still being worked out")).toBe(
          kind === "centroid",
        );
        expect(html.includes("17 more agents are being added.")).toBe(
          pendingCount === 17,
        );
        expect(html).not.toContain("0 more agents");
        expect(html).not.toContain('class="muted"');
      }
  });
  test("counts only approved connections, not pending agents, sightings or archived entries", () => {
    const html = render(<ProximityMap data={data} />);
    expect(html).toContain('class="proximity-count-number">2</div>');
    const pending = render(
      <ProximityMap
        data={{
          ...data,
          nodes: data.nodes.filter((node) => node.status !== "approved"),
        }}
      />,
    );
    expect(pending).toContain('class="proximity-count-number">0</div>');
    expect(pending).toContain('data-proximity-node="beta"');
  });

  test("renders rings, center, nodes, clusters, and indexing state", () => {
    const html = render(<ProximityMap data={data} />);

    expect(html).toContain("data-proximity-map");
    expect(html).toContain('data-proximity-ring="0.2"');
    expect(html).toContain('data-proximity-center="identity"');
    expect(html).toContain("This brain");
    expect(html).not.toContain(">you<");
    expect(html).toContain('data-proximity-node="alpha"');
    expect(html).toContain('data-proximity-node="beta"');
    expect(html).toContain('data-proximity-node="old"');
    expect(html).toContain('data-proximity-status="archived"');
    expect(html).toContain("proximity-archived-remnant");
    expect(html).toContain('stroke-opacity="0.045"');
    expect(html).toContain("archived");
    expect(html).toContain('data-proximity-node-cluster="cluster-0"');
    expect(html).toContain('data-proximity-cluster="research · 2"');
    expect(html).toContain('data-proximity-cluster-id="cluster-0"');
    expect(html).toContain("data-proximity-tooltip");
    expect(html).toContain("pending indexing");
  });

  test("gives the map the full card width — no chart column", () => {
    const html = render(<ProximityMap data={data} />);

    expect(html).not.toContain("proximity-hud-chart");
    expect(html).not.toContain("data-proximity-constellation");
    expect(html).not.toContain("data-proximity-freeagents");
    // constellations stay legible on the map itself
    expect(html).toContain('data-proximity-cluster="research · 2"');
    expect(html).toContain("proximity-cluster-label");
  });

  test("sizes the svg via CSS only — height is not a valid SVG length keyword", () => {
    const html = render(<ProximityMap data={data} />);
    // height="auto" is rejected by browsers ("<svg> attribute height:
    // Expected length") and logged as a console error on every page view;
    // both surfaces already size the svg in CSS (height:auto/min-height).
    expect(html).not.toContain('height="auto"');
  });

  test("charts sightings at half light, routed through their introducers", () => {
    const html = render(<ProximityMap data={data} />);

    expect(html).toContain('data-proximity-sighting="vale"');
    // threads grow from BOTH introducers, never from the center
    const threads = html.split("proximity-sighting-thread").length - 1;
    expect(threads).toBe(2);
    // hover metadata: readable names and matchable ids
    expect(html).toContain('data-proximity-via="Alpha · Gamma"');
    expect(html).toContain('data-proximity-via-ids="alpha gamma"');
  });

  test("skips sightings whose introducers are not on the map", () => {
    const orphaned: ProximityMapData = {
      ...data,
      sightings: [
        {
          id: "ghost",
          name: "Ghost",
          viaIds: ["nobody"],
          tags: [],
          distance: 0.3,
          bearing: 200,
        },
      ],
    };

    const html = render(<ProximityMap data={orphaned} />);
    expect(html).not.toContain('data-proximity-sighting="ghost"');
  });

  test("breathes a ripple whose arrival order is the proximity order", () => {
    const html = render(<ProximityMap data={data} />);

    expect(html).toContain("proximity-ripple");
    expect(html).toContain('attributeName="r"');
    // every non-archived bulb answers the wavefront when it arrives;
    // archived traces stay dark (alpha, beta, gamma — not old)
    const shimmers = html.split("proximityRippleShimmer").length - 1;
    expect(shimmers).toBe(3);
  });

  test("runs nutrient pulses along approved threads only", () => {
    const html = render(<ProximityMap data={data} />);

    expect(html).toContain("proximity-pulse");
    expect(html).toContain("<animateMotion");
    expect(html).toContain('href="#proximity-thread-dashboard-alpha"');
    expect(html).toContain('href="#proximity-thread-dashboard-gamma"');
    // no pulse rides a pending or archived thread
    expect(html).not.toContain('href="#proximity-thread-dashboard-beta"');
    expect(html).not.toContain('href="#proximity-thread-dashboard-old"');
  });

  test("namespaces SVG defs per surface so two maps can share a page", () => {
    const dashboardHtml = render(<ProximityMap data={data} />);
    const siteHtml = render(<ProximityMap data={data} surface="site" />);

    expect(dashboardHtml).toContain('id="proximity-blur-dashboard"');
    expect(dashboardHtml).toContain("url(#proximity-blur-dashboard)");
    expect(siteHtml).toContain('id="proximity-blur-site"');
    expect(siteHtml).toContain("url(#proximity-mist-site)");
    expect(siteHtml).not.toContain('id="proximity-blur-dashboard"');
  });

  test("the drawing is one labeled image with nothing focusable inside", () => {
    for (const surface of ["dashboard", "site"] as const) {
      const html = render(<ProximityMap data={data} surface={surface} />);
      const drawing = html.slice(
        html.indexOf("<svg"),
        html.lastIndexOf("</svg>"),
      );
      expect(drawing).toContain('role="img"');
      expect(drawing).not.toContain("tabindex");
      expect(html).not.toContain('role="button"');
    }
  });

  test("the dashboard pan is reached and scrolled from the keyboard", () => {
    const pan = (surface: "dashboard" | "site"): string =>
      /<div class="proximity-pan"[^>]*>/.exec(
        render(<ProximityMap data={data} surface={surface} />),
      )?.[0] ?? "";
    // The dashboard script makes it a named tab stop only while it scrolls.
    expect(pan("dashboard")).toContain(
      'data-map-pan-label="Agent proximity map"',
    );
    expect(pan("dashboard")).not.toContain("tabindex");
    // The site column never pans, so it carries no pan name.
    expect(pan("site")).not.toContain("data-map-pan-label");
    expect(proximityMapWidgetStyles).toContain(".proximity-pan:focus-visible");
  });

  test("lists every agent and sighting in words, nearest first", () => {
    const html = render(<ProximityAgentList data={data} />);
    expect(html).toContain("data-map-list");
    expect(html).toContain("List of agents (5)");
    const names = [
      ...html.matchAll(/data-summary-heading="true"[^>]*>([^<]*)</g),
    ].map((match) => match[1]);
    expect(names).toEqual(["Alpha", "Gamma", "Vale", "Old Agent", "Beta"]);
    expect(html).toContain("approved");
    expect(html).toContain("pending review");
    expect(html).toContain("archived");
    expect(html).toContain("sighting");
    expect(html).toContain("via Alpha, Gamma");
    expect(html).toContain("distance 0.25");
    expect(html).toContain("research · 2");
    expect(
      render(
        <ProximityAgentList data={{ ...data, nodes: [], sightings: [] }} />,
      ),
    ).toBe("");
  });

  test("the dashboard widget shows its list under the map", () => {
    const html = render(<AgentProximityWidget data={data} />);
    expect(html.indexOf("data-map-list")).toBeGreaterThan(
      html.indexOf("</svg>"),
    );
  });

  test("switches to dense label mode past the label budget", () => {
    const denseData: ProximityMapData = {
      ...data,
      nodes: Array.from({ length: 32 }, (_, index) => ({
        id: `agent-${index}`,
        slug: `agent-${index}`,
        name: `Agent ${index}`,
        kind: "person" as const,
        status: "approved" as const,
        tags: [],
        distance: 0.2 + (index % 10) * 0.05,
        bearing: (index * 137.5) % 360,
      })),
      clusters: [],
    };

    expect(render(<ProximityMap data={denseData} />)).toContain(
      "proximity-field--dense",
    );
    expect(render(<ProximityMap data={data} />)).not.toContain(
      "proximity-field--dense",
    );
  });
});

describe("proximityMapScript", () => {
  test("activates on tap, not just hover/focus — touch fires neither", () => {
    expect(proximityMapScript).toContain('addEventListener("click"');
    // A tap on the map ground dismisses whatever a previous tap lit up.
    expect(proximityMapScript).toContain("closest(");
  });

  test("clamps the tooltip inside the map on every edge", () => {
    // The horizontal clamp existed; without a bottom clamp a low node's
    // tooltip is clipped by the card's overflow:hidden.
    expect(proximityMapScript).toContain("offsetHeight");
  });
});

describe("ProximityMap placement pin", () => {
  test("draws every agent where the map has always placed it", () => {
    expect(render(<ProximityMap data={data} />)).toMatchSnapshot();
    expect(
      render(<ProximityMap data={data} surface="site" />),
    ).toMatchSnapshot();
  });
});

interface MarkElement {
  tag: string;
  attributes: Map<string, string>;
}

/** Every element drawn for a category, in document order. */
function proximityMarks(html: string, category: string): MarkElement[] {
  return [
    ...html.matchAll(
      new RegExp(
        `<(circle|path)([^>]*data-proximity-mark="${category}"[^>]*)>`,
        "g",
      ),
    ),
  ].map((match) => ({
    tag: match[1] ?? "",
    attributes: new Map(
      [...(match[2] ?? "").matchAll(/([\w-]+)="([^"]*)"/g)].map((pair) => [
        pair[1] ?? "",
        pair[2] ?? "",
      ]),
    ),
  }));
}

/**
 * What a mark looks like: everything but where it sits, and, for a
 * constellation, how far its members spread.
 */
function markLook(category: string): (mark: MarkElement) => [string, string][] {
  const placement =
    category === "constellation" ? ["cx", "cy", "d", "r"] : ["cx", "cy", "d"];
  return (mark) =>
    [...mark.attributes]
      .filter(([name]) => !placement.includes(name))
      .sort(([left], [right]) => left.localeCompare(right));
}

function splitProximityLegend(html: string): { map: string; legend: string } {
  const at = html.indexOf('class="proximity-legend"');
  return { map: html.slice(0, at), legend: html.slice(at) };
}

describe("ProximityMap legend", () => {
  // A pending person leads, so the first pending marks drawn are a person's.
  const pendingPerson: ProximityMapData["nodes"][number] = {
    id: "delta",
    slug: "delta",
    name: "Delta",
    kind: "person",
    status: "discovered",
    tags: [],
    distance: 0.3,
    bearing: 300,
  };
  const approvedTeam: ProximityMapData["nodes"][number] = {
    id: "epsilon",
    slug: "epsilon",
    name: "Epsilon",
    kind: "team",
    status: "approved",
    tags: [],
    distance: 0.35,
    bearing: 250,
  };
  const legendData: ProximityMapData = {
    ...data,
    nodes: [pendingPerson, ...data.nodes, approvedTeam],
  };

  test("lists every category the map draws, each with the map's own marks", () => {
    const { map, legend } = splitProximityLegend(
      render(<ProximityMap data={legendData} />),
    );
    expect(
      [...legend.matchAll(/data-proximity-legend="([^"]+)"/g)].map(
        (match) => match[1],
      ),
    ).toEqual(PROXIMITY_MAP_CATEGORIES.map((category) => category.id));
    for (const category of PROXIMITY_MAP_CATEGORIES) {
      expect(legend).toContain(`</svg>${category.label}</span>`);
      const legendMarks = proximityMarks(legend, category.id);
      expect(legendMarks.length).toBeGreaterThan(0);
      const drawn = proximityMarks(map, category.id).slice(
        0,
        legendMarks.length,
      );
      expect(drawn.map((mark) => mark.tag)).toEqual(
        legendMarks.map((mark) => mark.tag),
      );
      expect(drawn.map(markLook(category.id))).toEqual(
        legendMarks.map(markLook(category.id)),
      );
    }
  });

  test("names pending agents, sightings and constellations, and draws marks instead of glyphs", () => {
    const html = render(<ProximityMap data={legendData} />);
    const { legend } = splitProximityLegend(html);
    expect(PROXIMITY_MAP_CATEGORIES.map((category) => category.label)).toEqual([
      "person",
      "team",
      "organization",
      "pending review",
      "archived",
      "seen through a peer",
      "group",
    ]);
    const [ring] = proximityMarks(legend, "pending");
    expect(ring?.attributes.get("stroke")).toBe("var(--console-warn)");
    expect(ring?.attributes.get("stroke-dasharray")).toBe("2.4 2");
    expect(
      proximityMarks(legend, "team").filter(
        (mark) =>
          mark.attributes.get("fill") === "var(--console-accent)" &&
          mark.attributes.get("opacity") === undefined,
      ),
    ).toHaveLength(3);
    const [trace] = proximityMarks(legend, "archived");
    expect(trace?.attributes.get("fill")).toBe("var(--console-text-faint)");
    expect(legend).not.toMatch(/[●∴◌·]/);
    for (const svg of legend.matchAll(/<svg[^>]*>/g))
      expect(svg[0]).toContain('aria-hidden="true"');
  });
});

describe("archived agent labels stay readable", () => {
  const archivedLabelRules = (css: string): string[] =>
    [
      ...css.matchAll(
        /[^{}]*\[data-proximity-status="archived"\][^{}]*\.proximity-node-label[^{}]*\{([^}]*)\}/g,
      ),
    ].map((match) => match[1] ?? "");

  for (const [name, css] of [
    ["dashboard widget", proximityMapWidgetStyles],
    ["site section", proximityMapSiteStyles],
  ] as const) {
    test(`${name}: an archived label is italic, never faded`, () => {
      const rules = archivedLabelRules(css);
      expect(rules.length).toBeGreaterThan(0);
      for (const rule of rules) expect(rule).not.toContain("opacity");
      expect(rules.join(" ")).toContain("font-style: italic");
    });
  }
});

describe("map labels read at full contrast", () => {
  /**
   * Declarations of every rule whose selector ends on `selector`, but for
   * dense mode, which hides crowded labels until their agent is hovered.
   */
  const declarations = (css: string, selector: string): string =>
    [...css.matchAll(/([^{}]*)\{([^}]*)\}/g)]
      .filter(([, selectors = ""]) =>
        selectors
          .split(",")
          .some(
            (part) =>
              part.trim().endsWith(selector) && !part.includes("--dense"),
          ),
      )
      .map(([, , body = ""]) => body)
      .join(";");
  const LABELS = [
    ".proximity-node-label",
    ".proximity-center-label",
    ".proximity-strata-label",
    ".proximity-cluster-label",
  ];

  test("ring distances are drawn above the center and the threads that cross them", () => {
    const html = render(<ProximityMap data={data} />);
    const center = html.indexOf("data-proximity-center=");
    const lastThread = html.lastIndexOf("proximity-ripple");
    expect(center).toBeGreaterThan(0);
    for (const match of html.matchAll(/class="proximity-strata-label"/g)) {
      expect(match.index).toBeGreaterThan(center);
      expect(match.index).toBeGreaterThan(lastThread);
    }
  });

  test("no label text is drawn faded", () => {
    const html = render(<ProximityMap data={data} />);
    const labels = [...html.matchAll(/<text\b[^>]*>/g)].map(([tag]) => tag);
    expect(labels.length).toBeGreaterThan(0);
    for (const tag of labels) expect(tag).not.toMatch(/opacity/i);
  });

  for (const [name, css] of [
    ["dashboard widget", proximityMapWidgetStyles],
    ["site section", proximityMapSiteStyles],
  ] as const) {
    test(`${name}: every label is drawn over a halo of the map's ground`, () => {
      for (const label of LABELS) {
        const rules = declarations(css, label);
        expect(rules).toContain("paint-order: stroke");
        expect(rules).toMatch(/stroke: var\(--console-(bg-deep|card)\)/);
        expect(rules).not.toMatch(/(^|[^-])opacity/);
      }
    });

    test(`${name}: a sighting's name is quieter than an agent's, in a text color`, () => {
      expect(declarations(css, ".proximity-node-label")).toContain(
        "fill: var(--console-text-dim)",
      );
      expect(
        declarations(css, ".proximity-sighting .proximity-node-label"),
      ).toContain("fill: var(--console-text-muted)");
      expect(declarations(css, ".proximity-cluster-label")).toContain(
        "fill: var(--console-secondary-text)",
      );
    });
  }

  test("site section: text tokens are text colors, not faded ink", () => {
    for (const token of [
      "--console-text-muted",
      "--console-text-faint",
      "--console-secondary-text",
    ]) {
      const value = new RegExp(`${token}:([^;]*);`).exec(
        proximityMapSiteStyles,
      )?.[1];
      expect(value).toBeDefined();
      expect(value).not.toContain("transparent");
    }
  });
});
