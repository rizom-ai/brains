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
import { supportSections } from "../src/foundation/support";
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
  support: supportSections,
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
  "/",
  "/common-sense",
  "/support",
  "/writing",
  "/activities",
  "/labs/digital-autonomy",
];

describe("the Foundation's pages on rizom.ai", () => {
  test("Ask cites real chapters on the homepage", () => {
    const html = renderRoute("foundation");
    const pages = site.entityDisplay["site-content"]?.citationPages;
    for (const chapter of ["mission", "why", "board"]) {
      expect(pages?.[`foundation:${chapter}`]?.path).toBe(`/#${chapter}`);
      expect(html).toContain(`<section id="${chapter}"`);
    }
  });
  test("its home, two reading pages, its activities, its lab and its writing", () => {
    const paths = Object.fromEntries(
      site.routes.map((entry) => [entry.id, entry.path]),
    );
    expect(paths["foundation"]).toBe("/");
    expect(paths["common-sense"]).toBe("/common-sense");
    expect(paths["support"]).toBe("/support");
    expect(paths["writing"]).toBe("/writing");
    expect(paths["activities"]).toBe("/activities");
    expect(paths["digital-autonomy"]).toBe("/labs/digital-autonomy");
  });

  // The brain keeps its own text per section id. A section whose shape
  // changed takes a new id, so a brain holding the earlier text starts it
  // from the new copy instead of failing to build.
  test("the founding-supporters page keeps no reshaped section under its earlier id", () => {
    const ids = (route("support").sections ?? []).map((section) => section.id);
    expect(ids).toEqual([
      "ask",
      "goals",
      "why",
      "benefits",
      "proof",
      "giving",
      "pledge-form",
      "close",
    ]);
    for (const earlier of [
      "head",
      "opening",
      "why-now",
      "gets",
      "trust",
      "ways",
      "pledge",
    ]) {
      expect(ids).not.toContain(earlier);
    }
  });

  test("the home says what a Brain is before the mission, and asks for support last", () => {
    expect(
      (route("foundation").sections ?? []).map((section) => section.id),
    ).toEqual([
      "intro",
      "brain",
      "mission",
      "events",
      "writing",
      "why",
      "support",
      "board",
    ]);
    const html = renderRoute("foundation");
    expect(html.match(/<section [^>]*class="chapter"/g)).toHaveLength(8);
    for (const id of ["brain", "writing", "events", "support", "board"]) {
      expect(html).toContain(`<section id="${id}" class="chapter"`);
    }
  });

  test("every authored section starts from copy of its own", () => {
    for (const id of ["foundation", "common-sense", "support"]) {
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

  test("the home's events chapter leads to the activities page, which keeps the list", () => {
    const home = renderRoute("foundation");
    expect(home).toContain('<section id="events" class="chapter"');
    expect(home).toContain('<a href="/activities#events">All events →</a>');
    expect(home).not.toContain("Fatality!");
  });

  test("the three figures are set large, each with what it counts", () => {
    const html = renderRoute("foundation");
    expect(html).toContain('<dl class="figures">');
    expect(html).toContain("<dt>15+</dt><dd><b>Brains in use</b>");
    expect(html).toContain('href="/styles/foundation.css"');
  });

  test("the Brain chapter shows one real question, its answer and where to check it", () => {
    const html = renderRoute("foundation");
    expect(html).toContain(
      '<p class="asked-once__question">Why does the Rizom Foundation take no investors?</p><blockquote>',
    );
    expect(html).toContain(
      '<p class="asked-once__source"><a href="/common-sense">',
    );
  });

  test("the board is named, with each member's role", () => {
    const html = renderRoute("foundation");
    expect(html).toContain(
      "<li><b>Annebeth Wilton</b><span>Secretary · independent</span></li>",
    );
    expect(html.match(/· independent<\/span>/g)).toHaveLength(4);
  });

  test("the opening says what the Foundation makes, with a way to try it and one to support it", () => {
    const html = renderRoute("foundation");
    expect(html).toContain(
      '<section id="foundation-opening" class="chapter" data-title="Rizom">',
    );
    expect(html).toContain(
      "<h1><span>Your knowledge, </span><em>in\u00a0an\u00a0AI you\u00a0control.</em></h1>",
    );
    expect(html).toContain(
      '<p class="doors-in"><a href="/ask">See one in action →</a><a href="/support">Support us →</a></p>',
    );
    expect(html).not.toContain('id="foundation-hero"');
  });

  test("the mission leads to Common Sense and to the hubs page", () => {
    expect(renderRoute("foundation")).toContain(
      '<p class="doors-in"><a href="/common-sense">Read Common Sense →</a><a href="/hubs">For hubs and networks →</a></p></section><section id="events"',
    );
  });

  test("the board says how many are independent and what it decides", () => {
    const html = renderRoute("foundation");
    expect(html).toContain(
      '<div class="board__words"><h2>Four of the five board members <em>are independent.</em></h2><p>The board decides two things:',
    );
  });

  test("the supporters chapter leads to the supporters page with one button", () => {
    const html = renderRoute("foundation");
    expect(html).toContain(
      '<a class="cta" href="/support">Become a founding supporter</a></section>',
    );
    expect(html).not.toContain("mailto:");
    expect(html).toContain(
      "funds that back trustworthy AI in the public interest",
    );
  });

  test("the figures count use, independence and planned work, not code changes", () => {
    const html = renderRoute("foundation");
    expect(html).toContain(
      "<dt>1</dt><dd><b>Lab planned</b>Digital Autonomy, with a kick-off in early February 2027.",
    );
    expect(html).not.toContain("10,000");
  });

  test("the founding ask names no deadline", () => {
    const html = renderRoute("foundation") + renderRoute("support");
    expect(html).toContain("€115,000");
    expect(html).not.toContain("€50,000");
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

  test("the founding-supporters page opens on the ask and leads down to the pledge", () => {
    const html = renderRoute("support");
    expect(html.match(/<h1>/g)).toHaveLength(1);
    expect(html).toContain("<h1>Become a founding supporter</h1>");
    expect(html).toContain(
      '<p class="sup-ask__sum">€115,000</p><p>is about what the Foundation’s first year costs. Any amount towards it is welcome.</p><a class="sup-button" href="#pledge">Pledge as a founding supporter ↓</a>',
    );
    expect(html).toContain('<a href="#goals">What it pays for ↓</a>');
    expect(html).toContain('<section class="sup-goals" id="goals">');
    expect(html).toContain('<section class="sup-pledge" id="pledge">');
  });

  test("the four promises are numbered, the hub's first, with the way to what hubs are offered", () => {
    const html = renderRoute("support");
    expect(
      [...html.matchAll(/<span>(\d\d)<\/span><dt>([^<]+)<\/dt>/g)].map(
        ([, number, term]) => `${number} ${term}`,
      ),
    ).toEqual([
      "01 An ecosystem that remembers",
      "02 Organizations that hold their own memory",
      "03 A method that no longer depends on its author",
      "04 Research anyone can check",
    ]);
    expect(html).toContain(
      '<a href="/hubs">What the Foundation offers hubs →</a></dd>',
    );
  });

  test("the parts of the founding-supporters page carry pictograms, figures and links to check", () => {
    const html = renderRoute("support");
    expect(html).toContain(
      '<p class="sup-statement">The Foundation takes no investors, so that its work stays open for good and belongs to no one.</p>',
    );
    expect(html).not.toMatch(/why now|The timing is good/i);
    expect(
      [...html.matchAll(/data-glyph="([a-z]+)"/g)].map(([, name]) => name),
    ).toEqual(["file", "link", "person", "network", "person", "team"]);
    expect(html).toContain(
      "<div><b>15+</b><span>Brains in use</span><small>Each owned by whoever runs it.</small></div>",
    );
    expect(html).toContain("<h3>The work is already running.</h3>");
    expect(html).toContain("<h3>The structure protects what you fund.</h3>");
    expect(html).not.toContain("10,000");
    expect(html).toContain(
      '<p class="sup-links"><a href="https://github.com/rizom-ai/brains">Read the code on GitHub ↗</a><a href="/ask">Ask the Foundation’s Brain →</a><a href="/#board">Meet the board →</a></p>',
    );
    expect(html).not.toMatch(/ANBI|deductible/);
  });

  test("the founding-supporters page ends on the pledge form, the signature and a way back to Common Sense", () => {
    const html = renderRoute("support");
    expect(html).not.toContain("mailto:");
    expect(html).toContain(
      '<h2 id="pledge-title">Tell us what you have in mind.</h2>',
    );
    expect(html).toMatch(
      /<form id="pledge-form"[^>]* hidden="" action="\/contact" method="post">/,
    );
    expect(
      [...html.matchAll(/<label for="pledge-[a-z]+">([^<]+)<\/label>/g)].map(
        ([, label]) => label,
      ),
    ).toEqual([
      "You are writing for",
      "Your name",
      "Fund or organization",
      "Email address",
      "What you have in mind",
    ]);
    expect(html).toContain(
      "<option>A fund</option><option>An organization</option><option>Yourself</option>",
    );
    expect(html).toContain(
      '<button type="submit" class="sup-button">Send</button>',
    );
    // Without the script the form stays closed and /contact takes the pledge.
    expect(html).toContain(
      '<noscript><a class="sup-button" href="/contact?topic=Founding%20pledge">Open the contact form</a></noscript>',
    );
    expect(html).toContain('<script src="/method.js" defer=""></script>');
    expect(html.indexOf('id="pledge"')).toBeLessThan(
      html.indexOf("Jan Hein Hoogstad, founder and chair"),
    );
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
      expect(html).toContain('aria-label="rizom.ai"');
      expect(html).not.toContain('aria-label="Rizom sites"');
    }
    expect(page("/method")).toContain(
      '<div data-room="brain" class="relative">',
    );
  });

  test("every page asks for founding support in the bar, in one word on a phone", () => {
    for (const path of ["/method", "/ask", ...FOUNDATION_PAGES]) {
      const html = page(path);
      expect(html).toContain(">Become a founding supporter</span>");
      expect(html).toContain(">Pledge</span>");
      expect(html).not.toContain("Get started");
    }
  });

  test("the bar's logo leads home from every page, with no second link there", () => {
    for (const path of ["/", ...FOUNDATION_PAGES]) {
      const bar = page(path).slice(
        page(path).indexOf("<header"),
        page(path).indexOf("</header>"),
      );
      expect(bar.match(/<a href="\/"/g)).toHaveLength(1);
      expect(bar).toMatch(/<a href="\/" class="wordmark/);
    }
  });

  test("every page carries the same bar, the code one link away", () => {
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
    for (const path of ["/", "/method", "/hubs", "/ask", ...FOUNDATION_PAGES]) {
      expect(barLinks(path).slice(0, 5)).toEqual([
        "Hubs /hubs",
        "Ask /ask",
        "Method /method",
        "Activities /activities",
        "GitHub https://github.com/rizom-ai/brains",
      ]);
    }
  });

  test("only the homepage is told beside the drawing, of seven stages", () => {
    expect(page("/")).toContain(
      'class="figure commons-org" data-stage="0" data-stages="7"',
    );
    expect(page("/common-sense")).not.toContain("<figure");
    expect(page("/support")).not.toContain("<figure");
    expect(foundationOrganism.stageCount).toBe(7);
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
  test("the ring under Why a foundation has the same fourteen peers as the mission and no more traffic", () => {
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

  test("opens with the fourteen Brains apart: no thread drawn, none in its later place", () => {
    const rules = (stage: number): string[] =>
      foundationOrganism
        .css()
        .split("\n")
        .filter((line) =>
          line.startsWith(`.commons-org[data-stage="${stage}"] #commons-org-`),
        );
    const drawn = (stage: number): string[] =>
      rules(stage).filter(
        (line) => line.includes("-l-") && line.includes("stroke-dashoffset: 0"),
      );
    expect(drawn(0)).toHaveLength(0);
    expect(drawn(1)).toHaveLength(4);
    const places = (stage: number): string[] =>
      rules(stage).filter((line) => /#commons-org-art-L\d+ /.test(line));
    expect(places(0)).toHaveLength(14);
    for (const [i, line] of places(0).entries()) {
      expect(line.replace('data-stage="0"', "")).not.toBe(
        places(1)[i]?.replace('data-stage="1"', ""),
      );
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
