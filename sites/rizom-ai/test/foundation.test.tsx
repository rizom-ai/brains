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

/** A route's sections, rendered from the copy the package starts with. */
function renderRoute(id: string): string {
  return (route(id).sections ?? [])
    .map((section) => {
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

const FOUNDATION_PAGES = ["/foundation", "/common-sense", "/support"];

describe("the Foundation's pages on rizom.ai", () => {
  test("its home and two reading pages", () => {
    const paths = Object.fromEntries(
      site.routes.map((entry) => [entry.id, entry.path]),
    );
    expect(paths["foundation"]).toBe("/foundation");
    expect(paths["common-sense"]).toBe("/common-sense");
    expect(paths["support"]).toBe("/support");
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

  test("every section starts from copy of its own", () => {
    for (const id of ["foundation", "common-sense", "support"]) {
      for (const section of route(id).sections ?? []) {
        expect(section.content).toBeDefined();
      }
    }
  });

  test("members' writing points to each article on its author's own Brain", () => {
    const html = renderRoute("foundation");
    expect(html).toContain(
      '<a href="https://yeehaa.io/essays/scale-without-a-center">',
    );
    expect(html).toContain("<b>Scale Without a Center</b>");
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
    const html = ["foundation", "common-sense", "support"]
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
      expect(html).toMatch(
        /href="https:\/\/rizom\.ai"[^>]*aria-current="true"/,
      );
      expect(html).toContain('aria-label="rizom.ai"');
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
    for (const path of ["/", "/docs", ...FOUNDATION_PAGES]) {
      const bar = page(path).slice(
        page(path).indexOf("<header"),
        page(path).indexOf("</header>"),
      );
      expect(bar).toMatch(/<a href="\/foundation"[^>]*>Foundation<\/a>/);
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
  test("names no company and puts no one in the middle", () => {
    const svg = render(foundationOrganism.svg());
    expect(svg).not.toMatch(/B\.V\.|25%|license/);
    expect(svg).toContain("no one in the middle");
    expect(svg).toContain("the code, the method, the name, held in common");
  });
});
