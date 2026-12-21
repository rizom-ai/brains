/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import {
  z,
  type RouteDefinitionInput,
  type SiteSectionGroup,
} from "@rizom/site";
import site, { foundationOrganism } from "../src";
import { AiLayout } from "../src/layout";
import { foundationSections } from "../src/foundation/home";
import { readingSections } from "../src/foundation/reading";
import {
  WritingChapter,
  writingChapterSchema,
} from "../src/foundation/writing-chapter";

const componentSchema = z.custom<ComponentType<Record<string, unknown>>>(
  (value) => typeof value === "function",
);
const propsSchema = z.record(z.string(), z.unknown());

const route = (id: string): RouteDefinitionInput => {
  const found = site.routes.find((entry) => entry.id === id);
  if (!found) throw new Error(`no route ${id}`);
  return found;
};

const groups: Record<string, SiteSectionGroup> = {
  foundation: foundationSections,
  reading: readingSections,
};

/** The writing chapter, from what the archive's datasource reads. */
const writingChapter = (data: unknown = {}): string =>
  render(<WritingChapter {...writingChapterSchema.parse(data)} />);

const reference = (
  slug: string,
  title: string,
  publishedAt: string,
): Record<string, unknown> => ({
  id: slug,
  title,
  summary: `Summary of ${title}`,
  author: "Yeehaa",
  url: `https://yeehaa.io/essays/${slug}`,
  publishedAt,
  kicker: "New Institutions",
});

/**
 * A route's sections, rendered from the copy the package starts with; the
 * writing chapter, which reads the archive's datasource, as an empty archive.
 */
function renderRoute(id: string): string {
  return (route(id).sections ?? [])
    .map((section) => {
      if (section.template === "rizom:foundation-writing") {
        return writingChapter();
      }
      const [namespace = "", name = ""] = section.template.split(":");
      const definition = groups[namespace]?.sections[name];
      if (!definition) throw new Error(`no section ${section.template}`);
      return render(
        createElement(
          componentSchema.parse(definition.component),
          propsSchema.parse(definition.schema.parse(section.content)),
        ),
      );
    })
    .join("");
}

const FOUNDATION_PAGES = [
  "/foundation",
  "/common-sense",
  "/support",
  "/writing",
  "/events",
];

describe("the Foundation's pages on rizom.ai", () => {
  test("its home, two reading pages, its writing and its events", () => {
    const paths = Object.fromEntries(
      site.routes.map((entry) => [entry.id, entry.path]),
    );
    expect(paths["foundation"]).toBe("/foundation");
    expect(paths["common-sense"]).toBe("/common-sense");
    expect(paths["support"]).toBe("/support");
    expect(paths["writing"]).toBe("/writing");
    expect(paths["events"]).toBe("/events");
  });

  test("the home runs through eight chapters, in the mockup's order", () => {
    expect(
      (route("foundation").sections ?? []).map((section) => section.id),
    ).toEqual([
      "hero",
      "writing",
      "mission",
      "events",
      "support",
      "why",
      "board",
      "follow",
    ]);
    const html = renderRoute("foundation");
    expect(html.match(/<section [^>]*class="chapter"/g)).toHaveLength(8);
    for (const id of ["writing", "events", "support", "board"]) {
      expect(html).toContain(`<section id="${id}" class="chapter"`);
    }
  });

  test("every authored section starts from copy of its own", () => {
    for (const id of ["foundation", "common-sense", "support", "events"]) {
      for (const section of route(id).sections ?? []) {
        if (section.dataQuery) continue;
        expect(section.content).toBeDefined();
      }
    }
  });

  test("the home's writing chapter shows the three newest pieces and leads to all the writing", () => {
    const html = writingChapter({
      references: [
        reference("heroics", "Heroics Are Not Infrastructure", "2026-05-17"),
        reference("scale", "Scale Without a Center", "2026-11-10"),
        reference("cracks", "The Machine Finds The Cracks", "2026-10-05"),
        reference("platforms", "Infrastructure, Not Platforms", "2026-10-09"),
      ],
    });
    expect(html).toContain('<section id="writing" class="chapter"');
    expect([...html.matchAll(/<b>([^<]+)<\/b>/g)].map((m) => m[1])).toEqual([
      "Scale Without a Center",
      "Infrastructure, Not Platforms",
      "The Machine Finds The Cracks",
    ]);
    expect(html).toContain('<a href="https://yeehaa.io/essays/scale">');
    expect(html).toContain('<a href="/writing">All writing →</a>');
  });

  test("the home's writing chapter stands with nothing published yet", () => {
    const html = writingChapter();
    expect(html).toContain('<section id="writing" class="chapter"');
    expect(html).not.toContain('<ul class="entries">');
    expect(html).toContain('<a href="/writing">All writing →</a>');
  });

  test("the home's events chapter leads to the events page, which keeps the list", () => {
    const home = renderRoute("foundation");
    expect(home).toContain('<section id="events" class="chapter"');
    expect(home).toContain('<a href="/events">All events →</a>');
    expect(home).not.toContain("Fatality!");

    const events = renderRoute("events");
    expect(events).toContain('<ol class="thread-list">');
    expect(events).toContain(
      '<a href="https://luma.com/user/rizom"><div class="piece__source">Taipei, Rotterdam, Amsterdam</div><div class="piece__copy"><h2>Fatality!</h2>',
    );
    expect(events).toContain('href="/styles/writing.css"');
  });

  test("the three figures are set large, each with what it counts", () => {
    const html = renderRoute("foundation");
    expect(html).toContain('<dl class="figures">');
    expect(html).toContain("<dt>15+</dt><dd><b>Brains in use</b>");
    expect(html).toContain('href="/styles/foundation.css"');
  });

  test("the board is named, with each member's role", () => {
    const html = renderRoute("foundation");
    expect(html).toContain(
      "<li><b>Annebeth Wilton</b><span>Secretary · independent</span></li>",
    );
    expect(html.match(/· independent<\/span>/g)).toHaveLength(4);
  });

  test("its essays and research are followed on the organization's own ATProto account", () => {
    const html = renderRoute("foundation");
    expect(html).toContain('href="https://bsky.app/profile/rizom.ai"');
    expect(html).not.toContain("profile/rizom.foundation");
  });

  test("the founding ask names no deadline", () => {
    const html = renderRoute("foundation") + renderRoute("support");
    expect(html).toContain("€50,000");
    expect(html).not.toMatch(/31 December|deadline/i);
  });

  test("Common Sense reads as one column: its five assumptions numbered, its goals as a ledger", () => {
    const html = renderRoute("common-sense");
    expect(html).toContain("<h1>Common Sense</h1>");
    expect(html.match(/<li>/g)).toHaveLength(5);
    expect(html).toContain('<ol class="reading__assumptions">');
    expect(html.match(/<h2 id="goals">/g)).toHaveLength(1);
    expect(html).toContain('<dl class="reading__goals">');
    expect(html).toContain('href="/support"');
  });

  test("the founding-supporters page ends on the pledge and a way back to Common Sense", () => {
    const html = renderRoute("support");
    expect(html).toContain("<h1>Become a founding supporter</h1>");
    expect(html).toContain("mailto:yeehaa@rizom.ai?subject=Founding%20pledge");
    expect(html).toContain('<a href="/common-sense">Read Common Sense</a>');
  });

  test("the copy is in American spelling and speaks for the Foundation, not the company", () => {
    const html = ["foundation", "common-sense", "support", "events"]
      .map(renderRoute)
      .join("");
    expect(html).not.toMatch(/organis(?!m)|programme|licence|centre\b/i);
    expect(renderRoute("foundation")).not.toMatch(/B\.V\.|25%|the company/);
  });
});

describe("the Foundation's pages in rizom.ai's chrome", () => {
  const siteInfo = {
    title: "Rizom",
    description: "Intelligence of your own, connected to everyone else's.",
    url: "https://rizom.ai",
    copyright: "© 2026 Rizom",
    navigation: { primary: [], secondary: [] },
  };
  const page = (path: string): string =>
    render(
      <AiLayout
        sections={[]}
        title="Rizom"
        description={siteInfo.description}
        path={path}
        siteInfo={siteInfo}
      />,
    );

  test("are in the Foundation's light, on rizom.ai", () => {
    for (const path of FOUNDATION_PAGES) {
      const html = page(path);
      expect(html).toContain('<div data-room="foundation" class="relative">');
      expect(html).toContain('aria-label="rizom.ai"');
      expect(html).not.toContain('aria-label="Rizom sites"');
    }
    expect(page("/")).toContain('<div data-room="brain" class="relative">');
  });

  test("ask for founding support in the bar, in one word on a phone; the platform's pages offer to get started", () => {
    for (const path of FOUNDATION_PAGES) {
      const html = page(path);
      expect(html).toContain(">Become a founding supporter</span>");
      expect(html).toContain(">Pledge</span>");
    }
    expect(page("/")).toMatch(/<a href="\/#quickstart"[^>]*>Get started<\/a>/);
    expect(page("/")).not.toContain("Become a founding supporter");
  });

  test("the bar links the Foundation from every page", () => {
    for (const path of ["/", ...FOUNDATION_PAGES]) {
      const bar = page(path).slice(
        page(path).indexOf("<header"),
        page(path).indexOf("</header>"),
      );
      expect(bar).toMatch(/<a href="\/foundation"[^>]*>Foundation<\/a>/);
    }
  });

  test("every page carries the same bar: the site is the Foundation's, the platform's pages and its own alike", () => {
    const barLinks = (path: string): string[] => {
      const html = page(path);
      const bar = html.slice(
        html.indexOf("<header"),
        html.indexOf("</header>"),
      );
      const nav = bar.slice(bar.indexOf('aria-label="Site"'));
      return [...nav.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map(
        (m) => `${m[2]} ${m[1]}`,
      );
    };
    for (const path of ["/", "/method", "/ask", ...FOUNDATION_PAGES]) {
      expect(barLinks(path).slice(0, 5)).toEqual([
        "The Brain /",
        "Method /method",
        "Foundation /foundation",
        "Writing /writing",
        "Docs https://docs.rizom.ai",
      ]);
    }
  });

  test("only the Foundation's home is told beside its drawing, of six stages", () => {
    expect(page("/foundation")).toContain(
      'class="figure commons-org" data-stage="0" data-stages="6"',
    );
    expect(page("/common-sense")).not.toContain("<figure");
    expect(page("/support")).not.toContain("<figure");
    expect(foundationOrganism.stageCount).toBe(6);
  });

  test("rizom.ai serves both drawings' styles, the Foundation's stylesheet and the lexicons", () => {
    const assets = site.staticAssets ?? {};
    expect(assets["/styles/story.css"]).toContain(foundationOrganism.css());
    expect(assets["/styles/foundation.css"]).toContain(".reading {");
    expect(assets["/styles/foundation.css"]).toContain(".figures {");
    expect(
      Object.keys(assets).some((path) => path.startsWith("/atproto/")),
    ).toBe(true);
  });
});

describe("the Foundation's drawing", () => {
  test("the closing ring has the same fourteen peers as the mission and no more traffic", () => {
    const css = foundationOrganism.css();
    for (const stage of [2, 5]) {
      const rules = css
        .split("\n")
        .filter((line) =>
          line.startsWith(`.commons-org[data-stage="${stage}"] #commons-org-`),
        );
      expect(
        rules.filter(
          (line) => line.includes("-l-ar") && line.includes("opacity: 1;"),
        ),
      ).toHaveLength(14);
      if (stage === 5) {
        expect(
          rules.some(
            (line) => line.includes("-f-") && line.includes("opacity: 1;"),
          ),
        ).toBe(false);
      }
    }
  });

  test("names no company and puts no one in the middle", () => {
    const svg = render(foundationOrganism.svg());
    expect(svg).not.toMatch(/B\.V\.|25%|license/);
    expect(svg).toContain("no one in the middle");
    expect(svg.match(/id="commons-org-art-L\d+"/g)).toHaveLength(14);
    expect(svg).toContain('data-glyph="file"');
    expect(foundationOrganism.css()).not.toMatch(/work-org|brain-org/);
    expect(svg).toContain("the code, the method, the name, held in common");
  });
});
