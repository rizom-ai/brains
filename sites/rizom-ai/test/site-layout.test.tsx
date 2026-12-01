/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import { brainOrganism } from "../src/story/brain-organism";
import { createSiteLayout, rizomFooter } from "../src/site-layout";
import type { RizomLayoutProps } from "../src/rizom";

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
  test("on rizom.ai, the platform's and the Foundation's links stay on rizom.ai", () => {
    const [ai, foundation, work] = rizomFooter("ai");
    for (const column of [ai, foundation]) {
      expect(
        column?.links.every(
          (link) =>
            link.href.startsWith("/") ||
            link.href.startsWith("https://github.com"),
        ),
      ).toBe(true);
    }
    expect(
      work?.links.every((link) => link.href.startsWith("https://rizom.work")),
    ).toBe(true);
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
      "https://rizom.ai/foundation#events",
      "https://rizom.ai/support",
      "https://rizom.ai/foundation#board",
    ]);
  });
});
