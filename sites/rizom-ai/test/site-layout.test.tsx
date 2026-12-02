/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import type { JSX } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import type { SiteLayoutSlots, SiteSlotEntry } from "@rizom/site";
import site from "../src";
import { brainOrganism } from "../src/story/brain-organism";
import { createSiteLayout, rizomFooter } from "../src/site-layout";
import type { RizomLayoutProps } from "../src/rizom";
import { rizomRuntimeStaticAssets } from "../src/rizom/runtime/plugin";

const siteInfo: RizomLayoutProps["siteInfo"] = {
  title: "Rizom Work",
  description: "Brains for hubs and teams.",
  url: "https://rizom.work",
  copyright: "© 2026 Rizom",
  navigation: { primary: [], secondary: [] },
};

// A site built on the shared chrome, as rizom.work is: its light, a call to
// action that changes on one of its pages, and a drawing on its home.
const WorkLayout = createSiteLayout({
  site: "work",
  room: (path) => (path === "/partners" ? "brain" : "work"),
  barLinks: [
    { label: "For hubs", href: "/#hubs" },
    { label: "Partners", href: "/partners" },
  ],
  cta: (path) =>
    path === "/partners"
      ? { label: "Become a partner", href: "/contact" }
      : { label: "Talk to us", short: "Talk", href: "/contact" },
  footerColumns: rizomFooter("work"),
  footerNote: "Rizom B.V. runs hosting and client work under license.",
  figures: {
    "/": { className: "brain-org", organism: brainOrganism },
  },
});

function page(path: string): string {
  return render(
    <WorkLayout
      sections={[]}
      title="Rizom Work"
      description={siteInfo.description}
      path={path}
      siteInfo={siteInfo}
    />,
  );
}

const between = (html: string, from: string, to: string): string =>
  html.slice(html.indexOf(from), html.indexOf(to, html.indexOf(from)));

describe("one of the two sites", () => {
  test("names the two sites above the bar and marks its own", () => {
    const strip = between(page("/"), '<nav aria-label="Rizom sites"', "</nav>");
    expect(strip).toContain('href="https://rizom.ai"');
    expect(strip).toMatch(
      /href="https:\/\/rizom\.work"[^>]*aria-current="true"/,
    );
    expect(strip.match(/aria-current/g)).toHaveLength(1);
    expect(strip).not.toContain("rizom.foundation");
  });

  test("the wordmark carries the site's domain", () => {
    const bar = between(page("/"), "<header", "</header>");
    expect(bar).toMatch(/<a href="\/"[^>]*aria-label="rizom\.work"/);
    expect(bar).toContain(">work</span>");
  });

  test("a page can wear another light, and ask for something else", () => {
    expect(page("/")).toContain('<div data-room="work" class="relative">');
    expect(page("/partners")).toContain(
      '<div data-room="brain" class="relative">',
    );
    const bar = between(page("/partners"), "<header", "</header>");
    expect(bar).toMatch(/href="\/contact"[^>]*>Become a partner<\/a>/);
  });

  test("the call to action is one word where the full one does not fit", () => {
    const bar = between(page("/"), "<header", "</header>");
    expect(bar).toMatch(
      /href="\/contact"[^>]*><span class="hidden sm:inline">Talk to us<\/span><span class="sm:hidden">Talk<\/span>/,
    );
  });

  test("the footer's columns, the site's own links on this site and the others' on theirs", () => {
    const footer = page("/").slice(page("/").indexOf("<footer"));
    for (const heading of ["rizom.ai", "Rizom Foundation", "rizom.work"]) {
      expect(footer).toContain(`>${heading}</div>`);
    }
    expect(footer).toMatch(/<a href="\/#hubs"[^>]*>For hubs<\/a>/);
    expect(footer).toMatch(
      /<a href="https:\/\/rizom\.ai\/ask"[^>]*>Ask the network<\/a>/,
    );
    expect(footer).toMatch(
      /<a href="https:\/\/rizom\.ai\/common-sense"[^>]*>Common Sense<\/a>/,
    );
    expect(footer).toContain(
      "Rizom B.V. runs hosting and client work under license.",
    );
  });

  test("tells its story pages beside its drawing and leaves the others plain", () => {
    expect(page("/")).toContain('class="figure brain-org" data-stage="0"');
    expect(page("/contact")).not.toContain('class="story"');
  });
});

describe("the footer's columns", () => {
  test("on rizom.ai, the Foundation's site, only the platform's and the Foundation's links, all on rizom.ai", () => {
    const columns = rizomFooter("ai");
    expect(columns.map((column) => column.heading)).toEqual([
      "rizom.ai",
      "Rizom Foundation",
    ]);
    for (const column of columns) {
      expect(
        column.links.every(
          (link) =>
            link.href.startsWith("/") ||
            link.href.startsWith("https://github.com"),
        ),
      ).toBe(true);
    }
  });

  test("on rizom.work, all three columns", () => {
    expect(rizomFooter("work").map((column) => column.heading)).toEqual([
      "rizom.ai",
      "Rizom Foundation",
      "rizom.work",
    ]);
  });

  test("on rizom.work, rizom.ai's homepage, its docs and the Foundation's pages", () => {
    const [ai, foundation] = rizomFooter("work");
    expect(ai?.links.map((link) => link.href)).toEqual([
      "https://rizom.ai",
      "https://rizom.ai/docs",
      "https://rizom.ai/ask",
      "https://github.com/rizom-ai",
    ]);
    expect(foundation?.links.map((link) => link.href)).toEqual([
      "https://rizom.ai/foundation",
      "https://rizom.ai/common-sense",
      "https://rizom.ai/writing",
      "https://rizom.ai/events",
      "https://rizom.ai/support",
      "https://rizom.ai/foundation#board",
    ]);
  });
});

describe("the newsletter signup the brain offers", () => {
  // Stands in for the newsletter plugin's form, which it offers in the
  // footer-top slot only when the brain has a provider configured.
  const signupForm = (): JSX.Element => <form id="brain-signup" />;
  const offered: SiteLayoutSlots = {
    getSlot: (name: string): SiteSlotEntry[] =>
      name === "footer-top"
        ? [{ pluginId: "newsletter", render: signupForm }]
        : [],
    hasSlot: (name: string): boolean => name === "footer-top",
  };
  const nothingOffered: SiteLayoutSlots = {
    getSlot: (): SiteSlotEntry[] => [],
    hasSlot: (): boolean => false,
  };

  const WritingLayout = createSiteLayout({
    room: "brain",
    barLinks: [],
    cta: { label: "Get started", href: "/" },
    footerColumns: [],
    figures: {},
    signup: {
      after: (path) => path.startsWith("/essays/"),
      heading: "The next essay, by email",
      line: "New essays from Rizom, sent when they are published.",
      label: "Essays by email",
    },
  });

  function signupPage(
    path: string,
    slots: SiteLayoutSlots = offered,
    Layout = WritingLayout,
  ): string {
    return render(
      <Layout
        sections={[<article key="piece">The piece</article>]}
        title="Rizom"
        description={siteInfo.description}
        path={path}
        siteInfo={siteInfo}
        slots={slots}
      />,
    );
  }

  test("follows the piece on the pages it closes, and leaves the footer to it", () => {
    const html = signupPage("/essays/the-future-of-work-is-play");
    const main = between(html, "<main", "</main>");
    expect(main.indexOf("The piece")).toBeLessThan(
      main.indexOf('id="brain-signup"'),
    );
    expect(main).toContain("The next essay, by email");
    expect(main).toContain(
      "New essays from Rizom, sent when they are published.",
    );
    expect(html.slice(html.indexOf("<footer"))).not.toContain("brain-signup");
    expect(html.match(/id="brain-signup"/g)).toHaveLength(1);
  });

  test("sits in the footer's first column on every other page", () => {
    const html = signupPage("/");
    expect(between(html, "<main", "</main>")).not.toContain("brain-signup");
    const brand = between(html, 'class="footer-brand"', 'class="footer-base');
    expect(brand).toContain("Essays by email");
    expect(brand).toContain('id="brain-signup"');
  });

  test("brings its own stylesheet", () => {
    expect(signupPage("/")).toContain('href="/styles/signup.css"');
  });

  test("shows nothing when the brain offers no signup", () => {
    for (const path of ["/", "/essays/the-future-of-work-is-play"]) {
      const html = signupPage(path, nothingOffered);
      expect(html).not.toContain("Essays by email");
      expect(html).not.toContain("The next essay, by email");
      expect(html).not.toContain("/styles/signup.css");
    }
  });

  test("a site that names no place for it shows none", () => {
    expect(signupPage("/", offered, WorkLayout)).not.toContain("brain-signup");
  });
});

describe("text buttons on brass in light mode", () => {
  const LIGHT_BRASS = '[data-theme="light"] [data-room="brain"]';

  test("the bar's call to action takes the deep brass, and only lifts on hover in light mode", () => {
    expect(between(page("/"), "<header", "</header>")).toContain(
      'class="button bar__cta ',
    );
    const css = site.themeOverride ?? "";
    expect(css).toContain(
      `${LIGHT_BRASS} .bar__cta {\n  background-color: var(--color-accent-dark);`,
    );
    expect(css).toContain(
      '[data-theme="light"] .bar__cta:hover {\n  filter: none;',
    );
  });

  test("so do the signup's button and the story pages' links", () => {
    const sheet = (path: string): string =>
      (rizomRuntimeStaticAssets[path] ?? "").replace(/\s+/g, " ");
    const signup = sheet("/styles/signup.css");
    const story = sheet("/styles/story.css");
    for (const [css, selector] of [
      [signup, '.signup .newsletter-signup-form button[type="submit"]'],
      [story, ".cta"],
      [story, ".opening__door"],
    ] as const) {
      const rule = css.slice(css.indexOf(`${LIGHT_BRASS} ${selector}`));
      expect(css).toContain(`${LIGHT_BRASS} ${selector}`);
      expect(rule.slice(0, rule.indexOf("}"))).toContain(
        "background: var(--color-accent-dark)",
      );
    }
  });
});
