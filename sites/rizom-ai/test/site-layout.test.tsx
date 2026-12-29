/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import type { JSX } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import type { SiteLayoutSlots, SiteSlotEntry } from "@rizom/site";
import site from "../src";
import { brainOrganism } from "../src/story/brain-organism";
import {
  createSiteLayout,
  otherSiteColumns,
  ownColumns,
  type RizomSite,
} from "../src/site-layout";

/** A site's whole footer: the other site's columns, then its own. */
const rizomFooter = (site: RizomSite): ReturnType<typeof ownColumns> => [
  ...otherSiteColumns(site),
  ...ownColumns(site),
];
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
  words: {
    bar: [
      { label: "For hubs", href: "/#hubs" },
      { label: "Partners", href: "/partners" },
    ],
    cta: [
      { room: "work", label: "Talk to us", short: "Talk", href: "/contact" },
      { room: "brain", label: "Become a partner", short: "", href: "/contact" },
    ],
    columns: ownColumns("work"),
    note: "Rizom B.V. runs hosting and client work under license.",
    signup: null,
  },
  footer: (own) => [...otherSiteColumns("work"), ...own],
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

  test("stages an inline story and leaves the other pages plain", () => {
    expect(page("/")).toContain('class="story brain-org" data-stage="0"');
    expect(page("/contact")).not.toContain('class="story');
  });
});

describe("the footer's columns", () => {
  test("on rizom.ai, the Foundation's site, only the platform's and the Foundation's links, on rizom.ai or its docs", () => {
    const columns = rizomFooter("ai");
    expect(columns.map((column) => column.heading)).toEqual([
      "rizom.ai",
      "Rizom Foundation",
    ]);
    expect(columns[0]?.links[0]).toEqual({
      label: "Hubs and networks",
      href: "/hubs",
    });
    for (const column of columns) {
      expect(
        column.links.every(
          (link) =>
            link.href.startsWith("/") ||
            link.href.startsWith("https://github.com") ||
            link.href.startsWith("https://bsky.app") ||
            link.href === "https://docs.rizom.ai",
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
      "https://rizom.ai/hubs",
      "https://docs.rizom.ai",
      "https://rizom.ai/ask",
      "https://github.com/rizom-ai",
    ]);
    expect(foundation?.links.map((link) => link.href)).toEqual([
      "https://rizom.ai",
      "https://rizom.ai/common-sense",
      "https://rizom.ai/activities",
      "https://rizom.ai/writing",
      "https://rizom.ai/support",
      "https://rizom.ai/#board",
      "https://bsky.app/profile/rizom.ai",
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

  const NewsletterLayout = createSiteLayout({
    room: "brain",
    figures: {},
    words: {
      bar: [],
      cta: [{ room: "brain", label: "Get started", short: "", href: "/" }],
      columns: [],
      note: "",
      signup: { label: "Newsletter", line: "A letter from the site, monthly." },
    },
  });

  function signupPage(
    path: string,
    slots: SiteLayoutSlots = offered,
    Layout = NewsletterLayout,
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

  test("sits in the footer's first column, named and described, on every page", () => {
    for (const path of ["/", "/essays/a-piece", "/foundation"]) {
      const html = signupPage(path);
      expect(between(html, "<main", "</main>")).not.toContain("brain-signup");
      const brand = between(html, 'class="footer-brand"', 'class="footer-base');
      expect(brand).toContain(">Newsletter</div>");
      expect(brand).toContain("A letter from the site, monthly.");
      expect(brand).toContain('id="brain-signup"');
      expect(html.match(/id="brain-signup"/g)).toHaveLength(1);
    }
  });

  test("brings its own stylesheet", () => {
    expect(signupPage("/")).toContain('href="/styles/signup.css"');
  });

  test("shows nothing when the brain offers no signup", () => {
    const html = signupPage("/", nothingOffered);
    expect(html).not.toContain(">Newsletter</div>");
    expect(html).not.toContain("/styles/signup.css");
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

describe("the chrome's words", () => {
  test("are the brain's once it has them, in place of the starting words", () => {
    const html = render(
      <WorkLayout
        sections={[]}
        title="Rizom Work"
        description={siteInfo.description}
        path="/contact"
        siteInfo={siteInfo}
        copy={{
          bar: [{ label: "Voor hubs", href: "/#hubs" }],
          cta: [{ room: "work", label: "Praat met ons", href: "/contact" }],
          columns: [],
          note: "Rizom B.V.",
        }}
      />,
    );
    expect(html).toContain(">Voor hubs</a>");
    expect(html).toContain(">Praat met ons</a>");
    expect(html).not.toContain(">For hubs</a>");
    // The other site's columns stay: they are no one site's words.
    expect(html).toContain(">Rizom Foundation</div>");
  });

  test("are the starting words while the brain's do not read as chrome words", () => {
    const html = render(
      <WorkLayout
        sections={[]}
        title="Rizom Work"
        description={siteInfo.description}
        path="/contact"
        siteInfo={siteInfo}
        copy={{ menu: "Menu" }}
      />,
    );
    expect(html).toContain(">For hubs</a>");
  });
});
