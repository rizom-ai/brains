/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import { KnowledgeMap, knowledgeMapStyles } from "../src/knowledge-map";
import type { KnowledgeMapData } from "../src/knowledge-map-data";
import { KNOWLEDGE_MAP_CATEGORIES } from "@brains/contracts";

interface MarkElement {
  tag: string;
  attributes: Map<string, string>;
}

/** Every element drawn for a category, in document order. */
function marks(html: string, category: string): MarkElement[] {
  return [
    ...html.matchAll(
      new RegExp(
        `<(circle|path)([^>]*data-kmap-mark="${category}"[^>]*)>`,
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

/** What a mark looks like: everything but where it sits and when it blooms. */
function look(mark: MarkElement): [string, string][] {
  return [...mark.attributes]
    .filter(([name]) => !["cx", "cy", "d", "style"].includes(name))
    .sort(([left], [right]) => left.localeCompare(right));
}

function splitLegend(html: string): { map: string; legend: string } {
  const at = html.indexOf('class="kmap-legend"');
  return { map: html.slice(0, at), legend: html.slice(at) };
}

/* The shared knowledge-map renderer. Topics are soft-bounded blob zones
   (mist + dashed border + floating label), published points glow, source
   points stay quiet, and the whole render is deterministic so static builds
   stay stable. */

const data: KnowledgeMapData = {
  zones: [
    {
      id: "future-of-work",
      name: "Future of Work",
      x: 0.2,
      y: 0.25,
      memberIds: ["play-essay"],
    },
    {
      id: "staging",
      name: "Staging Deployment",
      x: 0.75,
      y: 0.7,
      memberIds: [],
    },
  ],
  points: [
    {
      id: "play-essay",
      entityType: "post",
      title: "The Future of Work is Play",
      kind: "published",
      x: 0.26,
      y: 0.3,
      zoneId: "future-of-work",
    },
    {
      id: "team-skill",
      entityType: "skill",
      title: "Team Assessment",
      kind: "skill",
      x: 0.6,
      y: 0.4,
      zoneId: null,
    },
    {
      id: "swot",
      entityType: "swot",
      title: "SWOT",
      kind: "pearl",
      x: 0.5,
      y: 0.8,
      zoneId: null,
    },
    {
      id: "blog-excerpt",
      entityType: "prompt",
      title: "blog excerpt",
      kind: "ground",
      x: 0.4,
      y: 0.6,
      zoneId: null,
    },
    {
      id: "cococo",
      entityType: "deck",
      title: "CoCoCo",
      kind: "published",
      x: 0.9,
      y: 0.15,
      zoneId: null,
    },
  ],
  counts: { entities: 7, topics: 2 },
};

describe("KnowledgeMap", () => {
  test("renders zones as labeled territories and kind-styled points", () => {
    const html = render(<KnowledgeMap data={data} />);

    // a zone with members carries its name and count; blob border is dashed
    expect(html).toContain("Future of Work · 1");
    expect(html).toContain("stroke-dasharray");

    // entities glow by kind without names: the glow is the statement, names
    // live in the console. Text discipline keeps the sky legible.
    expect(html).toContain("kmap-breathe");
    expect(html).not.toContain("The Future of Work is Play");
    expect(html).not.toContain("CoCoCo");

    // public visual classes avoid leaking internal entity taxonomy.
    expect(html).toContain("kmap-point--source");
    expect(html).toContain("kmap-point--context");
    expect(html).not.toContain("kmap-point--ground");
    expect(html).not.toContain("kmap-point--skill");
    expect(html).not.toContain("kmap-point--pearl");

    // colors ride surface-mapped custom properties, never literals
    expect(html).toContain("var(--kmap-");
  });

  test("empty zones stay silent — only member territories are named", () => {
    const html = render(<KnowledgeMap data={data} />);
    expect(html).toContain("Future of Work · 1");
    expect(html).not.toContain("Staging Deployment");

    const crowded: KnowledgeMapData = {
      zones: Array.from({ length: 8 }, (_, i) => ({
        id: `topic-${i}`,
        name: `Topic ${i}`,
        x: (i % 4) * 0.22 + 0.14,
        y: Math.floor(i / 4) * 0.34 + 0.22,
        memberIds: [`point-${i}`],
      })),
      points: Array.from({ length: 8 }, (_, i) => ({
        id: `point-${i}`,
        entityType: "post",
        title: `Point ${i}`,
        kind: "published" as const,
        x: (i % 4) * 0.22 + 0.14,
        y: Math.floor(i / 4) * 0.34 + 0.22,
        zoneId: `topic-${i}`,
      })),
      counts: { entities: 16, topics: 8 },
    };
    const crowdedHtml = render(<KnowledgeMap data={crowded} />);
    expect(crowdedHtml).toContain("Topic 0 · 1");
    expect(crowdedHtml).toContain("Topic 6 · 1");
    expect(crowdedHtml).not.toContain("Topic 7 · 1");
  });

  test("places compact cartographic labels as edge callouts with leaders", () => {
    const edgeData: KnowledgeMapData = {
      zones: [
        {
          id: "compact",
          name: "Compact Territory With Long Name",
          x: 0.12,
          y: 0.5,
          memberIds: ["p"],
        },
      ],
      points: [
        {
          id: "p",
          entityType: "post",
          title: "P",
          kind: "published",
          x: 0.12,
          y: 0.5,
          zoneId: "compact",
        },
      ],
      counts: { entities: 1, topics: 1 },
    };

    const html = render(<KnowledgeMap data={edgeData} />);
    expect(html).toContain("Compact Territory With Long Name · 1");
    expect(html).toContain("kmap-label-leader");
    expect(html).toContain('font-size="9"');
  });

  test("nearby zones can both label when cartographic callouts fit", () => {
    const collided: KnowledgeMapData = {
      zones: [
        { id: "a", name: "Alpha Systems", x: 0.5, y: 0.5, memberIds: ["p"] },
        {
          id: "b",
          name: "Beta Systems",
          x: 0.52,
          y: 0.5,
          memberIds: ["q", "r", "s"],
        },
      ],
      points: [
        {
          id: "p",
          entityType: "post",
          title: "P",
          kind: "published",
          x: 0.5,
          y: 0.52,
          zoneId: "a",
        },
        {
          id: "q",
          entityType: "post",
          title: "Q",
          kind: "published",
          x: 0.5,
          y: 0.52,
          zoneId: "b",
        },
        {
          id: "r",
          entityType: "skill",
          title: "R",
          kind: "skill",
          x: 0.51,
          y: 0.52,
          zoneId: "b",
        },
        {
          id: "s",
          entityType: "link",
          title: "S",
          kind: "pearl",
          x: 0.52,
          y: 0.52,
          zoneId: "b",
        },
      ],
      counts: { entities: 6, topics: 2 },
    };
    const html = render(<KnowledgeMap data={collided} />);
    expect(html).toContain("Beta Systems · 3");
    expect(html).toContain("Alpha Systems · 1");
  });

  test("draws faint semantic links between nearby territories", () => {
    const html = render(<KnowledgeMap data={data} />);
    expect(html).toContain("kmap-topic-link");
    expect(html).toContain('stroke-opacity="0.11"');
  });

  test("only zones holding members carry the mist", () => {
    const { map: html } = splitLegend(render(<KnowledgeMap data={data} />));
    const mists = html.match(/url\(#kmap-mist-dashboard\)/g) ?? [];
    // one zone with members in the fixture — exactly one mist fill
    expect(mists).toHaveLength(1);
  });

  test("the legend lists every shared category and draws each with the map's own mark", () => {
    const html = render(<KnowledgeMap data={data} />);
    const { map, legend } = splitLegend(html);
    for (const category of KNOWLEDGE_MAP_CATEGORIES) {
      expect(legend).toContain(`data-kmap-legend="${category.id}"`);
      expect(legend).toContain(`>${category.label}</text>`);
      const legendMarks = marks(legend, category.id);
      const drawn = marks(map, category.id);
      expect(legendMarks.length).toBeGreaterThan(0);
      // One drawn instance of the category: the first, with as many parts.
      const instance = drawn.slice(0, legendMarks.length);
      expect(instance.map((mark) => mark.tag)).toEqual(
        legendMarks.map((mark) => mark.tag),
      );
      expect(instance.map(look)).toEqual(legendMarks.map(look));
    }
    expect(
      [...legend.matchAll(/data-kmap-legend="([^"]+)"/g)].map((m) => m[1]),
    ).toEqual(KNOWLEDGE_MAP_CATEGORIES.map((category) => category.id));
  });

  test("the legend shows what was missing or wrong: background specks, the published core, the drawn zone border", () => {
    const { legend } = splitLegend(render(<KnowledgeMap data={data} />));
    const [speck] = marks(legend, "background");
    expect(speck?.attributes.get("r")).toBe("1.5");
    expect(speck?.attributes.get("fill")).toBe("var(--kmap-ink-faint)");
    const published = marks(legend, "published");
    expect(published.map((mark) => mark.attributes.get("r"))).toEqual([
      "15",
      "5",
      "2.1",
    ]);
    const border = marks(legend, "zone").find(
      (mark) => mark.attributes.get("stroke") === "var(--kmap-zone)",
    );
    expect(border?.attributes.get("class")).toBe("kmap-weave");
    expect(border?.attributes.get("stroke-opacity")).toBe("0.32");
    expect(legend).not.toContain('stroke-dasharray="2 2"');
  });

  test("includes accessible summary and an explanatory legend", () => {
    const html = render(<KnowledgeMap data={data} />);
    expect(html).toContain(
      'aria-labelledby="kmap-title-dashboard kmap-desc-dashboard"',
    );
    expect(html).toContain("Knowledge map");
    expect(html).toContain("7 entities and 2 topics");
    expect(html).toContain("Topic zone");
    expect(html).toContain("High signal");
    expect(html).toContain("Published");
    expect(html).not.toContain("skills");
    expect(html).not.toContain("references");
    expect(html).not.toContain("operational");
    expect(html).not.toContain("unfiled");
  });

  test("renders byte-identically across builds and switches surfaces", () => {
    expect(render(<KnowledgeMap data={data} />)).toBe(
      render(<KnowledgeMap data={data} />),
    );
    const site = render(<KnowledgeMap data={data} surface="site" />);
    expect(site).toContain("kmap--site");
    expect(site).toContain('aria-labelledby="kmap-title-site kmap-desc-site"');
  });
});

describe("KnowledgeMap labels read at full contrast", () => {
  /** Declarations of every rule naming `selector` as its last part. */
  const declarations = (selector: string): string =>
    [...knowledgeMapStyles.matchAll(/([^{}]*)\{([^}]*)\}/g)]
      .filter(([, selectors = ""]) =>
        selectors.split(",").some((part) => part.trim().endsWith(selector)),
      )
      .map(([, , body = ""]) => body)
      .join(";");

  test("territory names and legend names are text colors over a halo of the ground", () => {
    const html = render(<KnowledgeMap data={data} />);
    expect(html).toContain('fill="var(--kmap-zone-text)"');
    expect(html).not.toContain('fill="var(--kmap-zone)"');
    for (const label of [".kmap-label--zone", ".kmap-label--legend"]) {
      expect(declarations(label)).toContain("paint-order: stroke");
      expect(declarations(label)).toContain("stroke: var(--kmap-halo)");
    }
    expect(declarations(".kmap-label--legend")).toContain(
      "fill: var(--kmap-label)",
    );
    expect(declarations(".kmap")).toContain(
      "--kmap-zone-text: var(--console-secondary-text)",
    );
    expect(declarations(".kmap")).toContain(
      "--kmap-label: var(--console-text-dim)",
    );
    expect(declarations(".kmap")).toContain(
      "--kmap-halo: var(--console-bg-deep)",
    );
  });

  test("the legend is not faded: its marks are the map's and its names read", () => {
    expect(declarations(".kmap-legend")).not.toMatch(/(^|[^-])opacity/);
    const html = render(<KnowledgeMap data={data} />);
    for (const [tag] of html.matchAll(/<text\b[^>]*>/g))
      expect(tag).not.toMatch(/opacity/i);
  });
});
