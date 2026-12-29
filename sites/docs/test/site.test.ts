import { describe, expect, test } from "bun:test";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { defineSite } from "@rizom/site";
import { RIZOM_BRAND_ASSETS } from "@brains/brand-rizom";
import site from "../src";
import { DocsHomeDoors, DocsHomeHero, docsHomeSections } from "../src/home";
import {
  docsHomeContent,
  guidesContent,
  runContent,
} from "../src/home/content";
import { startingDirectory } from "../src/reader";
import { askSection, startingAsk } from "../src/ask";

const docsQuery = { entityType: "doc", query: { limit: 100 } };

function route(id: string): (typeof site.routes)[number] | undefined {
  return site.routes.find((item) => item.id === id);
}

describe("@rizom/site-docs", () => {
  test("exports a docs site definition", () => {
    expect(site.layouts["default"]).toBeDefined();
    expect(site.routes.map((item) => item.id)).toEqual([
      "docs-home",
      "guides",
      "run",
      "docs",
      "ask-docs",
    ]);
    expect(site.entityDisplay["doc"]?.pluralName).toBe("docs");
  });

  test("offers the Docs Brain alongside the indexes and cites handbook pages", () => {
    expect(route("ask-docs")).toMatchObject({
      path: "/ask-docs",
      navigation: { show: true, label: "Ask", slot: "primary", priority: 30 },
      sections: [
        { id: "desk", template: "reader:ask", content: startingAsk },
        { id: "answers", template: "faq:faq-section", dataQuery: {} },
      ],
    });
    expect(site.entityDisplay["doc"]?.citable).toBe(true);
    const example = {
      question: "Which?",
      section: "Guide",
      href: "//example.com",
    };
    expect(
      askSection.schema.safeParse({ ...startingAsk, examples: [example] })
        .success,
    ).toBe(false);
  });

  test("validates as a site", () => {
    expect(() => defineSite(site)).not.toThrow();
  });

  test("starts the opening and the doors from copy their sections accept", () => {
    const sections = docsHomeSections.sections;

    expect(
      sections["hero"]?.schema.safeParse(docsHomeContent.hero).success,
    ).toBe(true);
    expect(
      sections["doors"]?.schema.safeParse(docsHomeContent.doors).success,
    ).toBe(true);
  });

  test("keeps guide detail routes and lists only the task index in navigation", () => {
    expect(route("guides")?.navigation?.show).toBe(true);
    expect(site.entityDisplay["guide"]).toEqual({
      label: "Guide",
      citable: true,
      pluralName: "guides",
      layout: "default",
      paginate: false,
      navigation: { show: false },
    });
  });

  test("opens on the paths before the optional interactive example", () => {
    expect(route("docs-home")?.sections).toEqual([
      {
        id: "doors",
        template: "docs-home:doors",
        content: docsHomeContent.doors,
      },
      { id: "hero", template: "docs-home:hero", content: docsHomeContent.hero },
    ]);
  });

  test("the directory leads into references before the optional guide band", () => {
    expect(route("docs")?.sections).toEqual([
      { id: "header", template: "docs:doc-home-header", dataQuery: docsQuery },
      {
        id: "directory",
        template: "reader:directory",
        content: startingDirectory,
      },
      { id: "docs", template: "docs:doc-home-sections", dataQuery: docsQuery },
      {
        id: "guides",
        template: "guides:guide-band",
        dataQuery: { entityType: "guide", query: { limit: 100 } },
      },
    ]);
    expect(startingDirectory.startHref).toBe("/docs/getting-started");
  });

  test("ships the handbook and a matching icon without a runtime dependency on the private kit", () => {
    expect(site.staticAssets?.["/favicon.svg"]).toBe(
      RIZOM_BRAND_ASSETS.favicon,
    );
    expect(site.themeOverride).toContain(".docs-opening");
    expect(site.themeOverride).toContain(":not(pre) > code");
    expect(site.themeOverride).toContain(".ds-main .agent-list");
    expect(site.themeOverride).toContain("--ds-bar-height");
    expect(site.themeOverride).toContain(
      "footer:has([data-theme-toggle]):not(:has(a))",
    );
    expect(site.staticAssets?.["/scripts/docs-home.js"]).toContain(
      ".docs-article__body pre:not([tabindex])",
    );
  });

  test("handbook fragments preserve authored targets and distinguish repeated headings", () => {
    const script = site.staticAssets?.["/scripts/docs-home.js"];
    if (!script) throw new Error("Missing docs script");
    const headings = [
      "Config/deploy.yml",
      "Brain’s own",
      "Brain’s own",
      "Café",
      "…",
    ].map((textContent) => ({ textContent, id: "" }));
    new Function("document", script)({
      querySelector: () => null,
      querySelectorAll: (selector: string) =>
        selector.includes("h2") ? headings : [],
      getElementById: (id: string) =>
        id === "brains-own" || headings.find((h) => h.id === id),
    });
    expect(headings.map((h) => h.id)).toEqual([
      "configdeployyml",
      "brains-own-1",
      "brains-own-2",
      "café",
      "",
    ]);
  });

  test("moves the same stage links to the opening and back on rotation", () => {
    const script = site.staticAssets?.["/scripts/docs-home.js"];
    if (!script) throw new Error("Missing docs script");
    function move(this: object, node: { parentElement: object }): void {
      node.parentElement = this;
    }
    const stages = { prepend: move };
    const opening = { appendChild: move };
    const rail: { parentElement: object } = { parentElement: stages };
    const viewport = Object.assign(new EventTarget(), { matches: true });
    const elements = new Map<string, unknown>([
      ["[data-guide-rail]", rail],
      ["[data-guide-opening]", opening],
    ]);
    new Function("document", "window", script)(
      {
        querySelector: (selector: string) => elements.get(selector),
        querySelectorAll: () => [],
        getElementById: () => null,
      },
      { matchMedia: () => viewport },
    );
    expect(rail.parentElement).toBe(opening);
    viewport.matches = false;
    viewport.dispatchEvent(new Event("change"));
    expect(rail.parentElement).toBe(stages);
  });

  test("serves the home's script as a file and loads it on every page", () => {
    expect(site.staticAssets?.["/scripts/docs-home.js"]).toContain(
      'getElementById("docs-home-brain")',
    );
    expect(site.headScripts).toContain(
      '<script src="/scripts/docs-home.js" defer></script>',
    );
  });
});

describe("the home's copy", () => {
  test("separates orientation, everyday tasks and technical setup", () => {
    expect(docsHomeContent.doors.doors.map((door) => door.href)).toEqual([
      "/docs/getting-started",
      "/guides",
      "/run",
    ]);
    for (const [id, content] of [
      ["guides", guidesContent],
      ["run", runContent],
    ] as const) {
      expect(route(id)?.sections).toEqual([
        { id: "tasks", template: "docs-home:doors", content },
      ]);
      expect(content.doors.every((group) => group.links.length > 0)).toBe(true);
    }
  });
});

describe("DocsHomeHero", () => {
  const html = render(h(DocsHomeHero, docsHomeContent.hero));

  test("introduces the example below the page heading", () => {
    expect(html).toContain('id="docs-home-title">What happens to a file?</h2>');
    expect(html).not.toContain("<h1");
  });

  test("names every source, file and destination as a node with its route", () => {
    for (const story of ["draft", "pdf", "link", "photo"]) {
      expect(html).toContain(`data-story="${story}"`);
    }
    expect(html).toContain("on-slowness.md");
    expect(html).toContain("Your site and newsletter");
    expect(html).toContain('data-node="core"');
  });

  test("keeps the lists intact and uses native controls for all thirteen nodes", () => {
    expect(html.match(/<li\b/g)).toHaveLength(13);
    expect(html.match(/<button type="button"/g)).toHaveLength(13);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
    expect(html).not.toContain('role="button"');
  });

  test("exposes every story without requiring the file diagram", () => {
    const ends = [...html.matchAll(/<ul class="dh-ends">(.*?)<\/ul>/gs)];
    const stories = ends.flatMap(([list]) =>
      [...list.matchAll(/data-story="([^"]+)"/g)].map((match) => match[1]),
    );
    expect(stories.sort()).toEqual(
      Object.keys(docsHomeContent.hero.captions).sort(),
    );
  });

  test("opens on the draft's route, with every route's caption at hand", () => {
    expect(html).toContain(docsHomeContent.hero.captions.draft);
    expect(html).toContain("data-captions=");
  });
});

describe("DocsHomeDoors", () => {
  const html = render(h(DocsHomeDoors, docsHomeContent.doors));

  test("offers native links without putting installation on the homepage", () => {
    expect(html.match(/<a class="dh-path"/g)).toHaveLength(3);
    expect(html).not.toContain("brain init");
    expect(html).toContain('href="/docs/getting-started"');
    expect(render(h(DocsHomeDoors, guidesContent))).toContain(
      'href="/docs/getting-started#save-your-first-note"',
    );
    expect(render(h(DocsHomeDoors, runContent))).toContain("<code>team</code>");
  });

  test("only accepts paths within the handbook", () => {
    for (const href of ["//elsewhere.example", "javascript:void(0)"]) {
      const data = structuredClone(docsHomeContent.doors);
      const door = data.doors[0];
      if (!door) throw new Error("Missing doorway");
      door.href = href;
      expect(
        docsHomeSections.sections["doors"]?.schema.safeParse(data).success,
      ).toBe(false);
    }
  });
});
