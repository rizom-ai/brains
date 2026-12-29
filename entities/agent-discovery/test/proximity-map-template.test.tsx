/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import { getTemplates } from "../src/lib/register-templates";
import type { ProximityMapData } from "../src/lib/proximity-map-schema";
import { operatorViewStylexCSS } from "@rizom/brain-ui/internal";
import { AgentProximityMapTemplate } from "../src/templates/proximity-map-template";
import { proximityMapSiteStyles } from "../src/proximity-map";

test("the homepage uses the same site-map styles exported for other site compositions", () => {
  expect(render(AgentProximityMapTemplate(data))).toContain(
    `<style>${proximityMapSiteStyles}</style>`,
  );
});

test("standalone site sections include compiled empty-state styling", () => {
  const html = render(
    AgentProximityMapTemplate({
      ...data,
      nodes: [],
      sightings: [],
      clusters: [],
      center: { kind: "centroid" },
      pendingCount: 17,
    }),
  );
  expect(html).toContain(operatorViewStylexCSS);
  expect(html).toContain("No connected agents yet.");
  expect(html).toContain(
    "This brain&#x27;s own place on the map is still being worked out.",
  );
  expect(html).toContain("17 more agents are being added.");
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
      viaIds: ["alpha"],
      tags: ["research"],
      distance: 0.44,
      bearing: 120,
    },
  ],
  distanceRange: { min: 0.25, max: 0.5 },
  pendingCount: 1,
};

describe("AgentProximityMapTemplate", () => {
  test("a page-opening map can own h1 without changing section defaults", () => {
    expect(render(<AgentProximityMapTemplate {...data} />)).toContain(
      '<h2 class="agent-proximity-site__heading">',
    );
    expect(
      render(<AgentProximityMapTemplate {...data} headingLevel="h1" />),
    ).toContain('<h1 class="agent-proximity-site__heading">');
    const formatter = getTemplates()["proximity-map"]?.overlayFormatter;
    if (!formatter) throw new Error("Missing proximity overlay formatter");
    expect(
      formatter.parse("# Network\n\n## Heading Level\nh1\n"),
    ).toMatchObject({ headingLevel: "h1" });
    expect(() =>
      formatter.parse("# Network\n\n## Heading Level\nscript\n"),
    ).toThrow();
  });
  test("renders the shared map in its paper site climate", () => {
    const html = render(<AgentProximityMapTemplate {...data} />);

    expect(html).toContain('class="agent-proximity-site"');
    expect(html).toContain("The rhizome grows");
    expect(html).toContain("proximity-field--site");
    // the site crop follows the map center so it stays valid if the
    // dashboard composition shifts
    expect(html).toContain('viewBox="180 0 680 520"');
    expect(html).toContain("research · 2");
    // Rev-10 foot: a quiet caption attached to the map, honest counts only.
    expect(html).toContain("constellations discovered");
    expect(html).toContain("the map is live");
    expect(html).toContain("pending semantic indexing");
    expect(html).toContain('href="/agents"');
    // The map in words, under the map and its caption, for everyone.
    expect(html).toContain("List of agents (4)");
    expect(html.indexOf("data-map-list")).toBeGreaterThan(
      html.indexOf("the map is live"),
    );
    expect(html).not.toContain("tabindex");
    expect(html).not.toContain("proximity-hud-title");
    // The big-number ledger and the kind legend are gone.
    expect(html).not.toContain("archived traces");
    expect(html).not.toContain("agent-proximity-site__legend");
    expect(html).not.toContain("agent-proximity-site__stat-number");
  });

  test("renders byte-identically across consecutive builds", () => {
    expect(render(<AgentProximityMapTemplate {...data} />)).toBe(
      render(<AgentProximityMapTemplate {...data} />),
    );
  });

  test("renders authored hero copy over the map when copy fields are present", () => {
    const authored: ProximityMapData = {
      ...data,
      kicker: "The network, live",
      headingLead: "This is what expertise looks like",
      headingAccent: "when it's alive",
      lede: "Rizom is the way in: *an agent that speaks for you*, and more.",
      ctaLabel: "Meet the agents",
      ctaHref: "/network",
    };
    const html = render(<AgentProximityMapTemplate {...authored} />);

    expect(html).toContain("This is what expertise looks like");
    expect(html).toContain("when it&#x27;s alive");
    expect(html).toContain("The network, live");
    // Asterisk emphasis in the authored lede renders as <b>.
    expect(html).toContain("<b>an agent that speaks for you</b>");
    expect(html).toContain("Rizom is the way in:");
    expect(html).toContain('href="/network"');
    expect(html).toContain(">Meet the agents<");
    // The plugin default must be fully replaced, not appended.
    expect(html).not.toContain("The rhizome grows");
  });

  test("falls back to the plugin default copy when none is authored", () => {
    const html = render(<AgentProximityMapTemplate {...data} />);
    expect(html).toContain("The rhizome grows");
    expect(html).toContain('href="/agents"');
  });

  test("schema accepts optional authored copy fields (overlay-mergeable)", () => {
    const template = getTemplates()["proximity-map"];
    if (!template) throw new Error("proximity-map template not found");
    expect(
      template.schema.safeParse({ ...data, headingLead: "Custom" }).success,
    ).toBe(true);
  });

  test("registers an overlayFormatter that round-trips authored copy markdown", () => {
    const template = getTemplates()["proximity-map"];
    if (!template) throw new Error("proximity-map template not found");
    expect(template.overlayFormatter).toBeDefined();

    // Decoded copy: format writes the schema's output shape, defaults included.
    const copy = {
      kicker: "The network, live",
      headingLead: "This is what expertise looks like",
      headingAccent: "when it's alive",
      headingLevel: null,
      lede: "Independent minds.",
      ctaLabel: "Meet the agents",
      ctaHref: "/network",
    };
    const markdown = template.overlayFormatter?.format(copy) ?? "";
    // Authored as flat section-file headings, like every other content section.
    expect(markdown).toContain("## Kicker");
    expect(markdown).toContain("## Heading Lead");

    const parsed = template.overlayFormatter?.parse(markdown);
    expect(parsed).toMatchObject(copy);
  });

  test("registers a public datasource template and a CSP-safe runtime script asset", () => {
    const template = getTemplates()["proximity-map"];
    if (!template) throw new Error("proximity-map template not found");

    expect(template.dataSourceId).toBe("agent-discovery:proximity-map");
    expect(template.requiredPermission).toBe("public");
    expect(template.schema.safeParse(data).success).toBe(true);
    expect(template.runtimeScripts).toHaveLength(1);
    expect(template.runtimeScripts?.[0]?.defer).toBe(true);
    // A real file, not a data: URI — data: script srcs are blocked by any
    // script-src CSP, which would silently kill all map interactivity.
    const src = template.runtimeScripts?.[0]?.src ?? "";
    expect(src).toBe("/scripts/agent-proximity-map.js");
    expect(template.staticAssets?.[src]).toContain("[data-proximity-map]");
  });
});

/** WCAG relative luminance of a #rrggbb color. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((start) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const [red = 0, green = 0, blue = 0] = channels;
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

test("with no theme loaded, the call to action's fallback colors read at AA", () => {
  const accent =
    /--console-accent: var\(--color-accent, var\(--color-brand, (#[0-9a-f]{6})\)\)/.exec(
      proximityMapSiteStyles,
    )?.[1];
  const card = /--console-card: var\(--color-bg, (#[0-9a-f]{6})\)/.exec(
    proximityMapSiteStyles,
  )?.[1];
  if (!accent || !card) throw new Error("Missing fallback colors");
  const [light, dark] = [luminance(card), luminance(accent)].sort(
    (a, b) => b - a,
  );
  expect(((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)).toBeGreaterThanOrEqual(
    4.5,
  );
});
