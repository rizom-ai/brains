/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import type { JSX } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import type { SiteLayoutSlots, SiteSlotEntry } from "@rizom/site";
import { AiLayout } from "../src/layout";
import type { RizomLayoutProps } from "../src/rizom";

const siteInfo: RizomLayoutProps["siteInfo"] = {
  title: "Rizom",
  description: "Own the intelligence you already have.",
  url: "https://rizom.ai",
  copyright: "© 2026 Rizom",
  navigation: { primary: [], secondary: [] },
};

function renderChrome(path: string): string {
  return render(
    <AiLayout
      sections={[]}
      title="Rizom"
      description={siteInfo.description}
      path={path}
      siteInfo={siteInfo}
    />,
  );
}

function bar(html: string): string {
  return html.slice(html.indexOf("<header"), html.indexOf("</header>"));
}

describe("the one bar", () => {
  test("carries the docs, the Ask room and the code, one call to action and the theme toggle", () => {
    const html = bar(renderChrome("/"));
    for (const href of [
      "/docs",
      "/ask",
      "https://github.com/rizom-ai/brains",
    ]) {
      expect(html).toContain(`href="${href}"`);
    }
    expect(html).toMatch(/<a href="\/#quickstart"[^>]*>Get started<\/a>/);
    expect(html).not.toContain('href="/brain');
    expect(html).not.toContain("Book an audit");
    expect(html).toContain('id="themeToggle"');
    expect(html).toContain('aria-label="Toggle color theme"');
    expect(html).toMatch(/<a href="\/"[^>]*aria-label="rizom.ai"/);
  });

  test("marks the current page and no other", () => {
    const docs = bar(renderChrome("/docs/install"));
    expect(docs).toMatch(/href="\/docs"[^>]*aria-current="page"/);
    expect(docs.match(/aria-current="page"/g)).toHaveLength(1);
    expect(bar(renderChrome("/"))).not.toContain('aria-current="page"');
  });

  test("sits under the strip of the two sites, rizom.ai current", () => {
    const html = renderChrome("/");
    const strip = html.slice(
      html.indexOf('aria-label="Rizom sites"'),
      html.indexOf("<header"),
    );
    expect(strip).toMatch(/href="https:\/\/rizom\.ai"[^>]*aria-current="true"/);
    expect(strip).toContain('href="https://rizom.work"');
    expect(strip).not.toContain("rizom.foundation");
    expect(html).not.toContain('href="/network"');
  });

  test("keeps the platform's light on the page", () => {
    expect(renderChrome("/")).toContain('data-room="brain"');
  });
});

describe("the story shell", () => {
  test("tells the homepage as the Brain story beside its drawing, with the reading thread", () => {
    const html = renderChrome("/");
    expect(html).toContain('class="story"');
    expect(html).toContain('class="chapters"');
    expect(html).toContain('class="figure brain-org" data-stage="0"');
    expect(html).toContain('class="rail"');
    expect(html).toContain('href="/styles/story.css"');
    expect(html).not.toContain("living-org");
  });

  test("tells /ask as a story around the Ask room, with no figure of its own", () => {
    const html = renderChrome("/ask");
    expect(html).toContain('<div class="story story--room" data-ask-room="">');
    expect(html).toContain('class="chapters"');
    expect(html).toContain('class="rail"');
    expect(html).not.toContain("<figure");
    expect(html).toContain('href="/styles/story.css"');
  });

  test("has no Brain page apart from the homepage", () => {
    expect(renderChrome("/brain")).not.toContain("<figure");
  });

  test("leaves pages without a story on the plain shell", () => {
    const html = renderChrome("/writing");
    expect(html).not.toContain('class="story"');
    expect(html).not.toContain('class="rail"');
  });

  test("the footer has rizom.ai's columns, the platform's and the Foundation's, and rizom.work's", () => {
    const html = renderChrome("/");
    const footer = html.slice(html.indexOf("<footer"));
    for (const heading of ["rizom.ai", "Rizom Foundation", "rizom.work"]) {
      expect(footer).toContain(`>${heading}</div>`);
    }
    expect(footer).not.toContain("rizom.foundation");
    expect(footer).toMatch(/<a href="\/"[^>]*>The Brain<\/a>/);
    expect(footer).toMatch(/<a href="\/docs"[^>]*>Documentation<\/a>/);
    expect(footer).not.toContain("docs.rizom.ai");
  });

  test("the footer names the Rizom Foundation as the publisher, holding the open-source code", () => {
    const html = renderChrome("/");
    const footer = html.slice(html.indexOf("<footer"));
    expect(footer).toContain(
      "Published by the Rizom Foundation, which holds the code: open source, runtime AGPL-3.0, SDK and contracts Apache-2.0.",
    );
  });

  test("the footer drops the network", () => {
    const html = renderChrome("/");
    const footer = html.slice(html.indexOf("<footer"));
    expect(footer).not.toContain('href="/network"');
    expect(footer).not.toContain("The workshop");
  });

  test("the footer links to no quiz, as none exists", () => {
    const footer = renderChrome("/").slice(
      renderChrome("/").indexOf("<footer"),
    );
    expect(footer).not.toContain("quiz");
  });

  test("the footer's way to talk to the practice opens rizom.work's contact form", () => {
    const footer = renderChrome("/").slice(
      renderChrome("/").indexOf("<footer"),
    );
    expect(footer).toMatch(
      /<a href="https:\/\/rizom\.work\/contact"[^>]*>Talk to us<\/a>/,
    );
    expect(footer).not.toContain("#contact");
  });
});

// The Foundation speaks on rizom.ai: its pages are here, in its own light.
describe("the Foundation, on rizom.ai", () => {
  test("the footer links its pages on this site", () => {
    const html = renderChrome("/");
    const footer = html.slice(html.indexOf("<footer"));
    expect(footer).toMatch(/<a href="\/foundation"[^>]*>The Foundation<\/a>/);
    expect(footer).toMatch(/<a href="\/common-sense"[^>]*>Common Sense<\/a>/);
    expect(footer).toMatch(/<a href="\/writing"[^>]*>Writing<\/a>/);
    expect(footer).toMatch(/<a href="\/events"[^>]*>Events<\/a>/);
    expect(footer).toMatch(/<a href="\/support"[^>]*>Founding supporters<\/a>/);
    expect(footer).toMatch(/<a href="\/foundation#board"[^>]*>The board<\/a>/);
  });

  test("its home is told beside its own drawing", () => {
    expect(renderChrome("/foundation")).toContain(
      'class="figure commons-org" data-stage="0"',
    );
  });
});

// Rizom Work speaks on its own site; rizom.ai sends its readers there.
describe("Rizom Work, on rizom.work", () => {
  test("the bar and the footer link rizom.work, not a room here", () => {
    const html = renderChrome("/");
    expect(html).not.toMatch(/href="\/work/);
    const footer = html.slice(html.indexOf("<footer"));
    expect(footer).toContain('href="https://rizom.work/#hubs"');
    expect(footer).toContain('href="https://rizom.work/#teams"');
    expect(footer).not.toContain("The Knowledge Audit");
  });

  test("rizom.ai has no Work page told beside a drawing", () => {
    expect(renderChrome("/work")).not.toContain("<figure");
  });
});

describe("the newsletter signup, when the brain offers one", () => {
  const signupForm = (): JSX.Element => <form id="brain-signup" />;
  const slots: SiteLayoutSlots = {
    getSlot: (name: string): SiteSlotEntry[] =>
      name === "footer-top"
        ? [{ pluginId: "newsletter", render: signupForm }]
        : [],
    hasSlot: (name: string): boolean => name === "footer-top",
  };

  function withSignup(path: string): string {
    return render(
      <AiLayout
        sections={[]}
        title="Rizom"
        description={siteInfo.description}
        path={path}
        siteInfo={siteInfo}
        slots={slots}
      />,
    );
  }

  const main = (html: string): string =>
    html.slice(html.indexOf("<main"), html.indexOf("</main>"));
  const footer = (html: string): string => html.slice(html.indexOf("<footer"));

  test("closes each essay", () => {
    const html = withSignup("/essays/the-future-of-work-is-play");
    expect(main(html)).toContain("The next essay, by email");
    expect(main(html)).toContain('id="brain-signup"');
    expect(footer(html)).not.toContain('id="brain-signup"');
  });

  test("sits in the footer on every other page, the essays' index among them", () => {
    for (const path of ["/", "/essays", "/writing", "/foundation"]) {
      const html = withSignup(path);
      expect(main(html)).not.toContain('id="brain-signup"');
      expect(footer(html)).toContain("Essays by email");
      expect(footer(html)).toContain('id="brain-signup"');
    }
  });
});
