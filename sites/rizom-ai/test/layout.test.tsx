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
  test("leads with the Brain, keeps Docs as a utility and offers one menu on phones", () => {
    const html = bar(renderChrome("/"));
    expect(html).toContain('popover="auto"');
    expect(html).toContain('popoverTarget="site-menu"');
    expect(html.match(/id="themeToggle"/g)).toHaveLength(1);
    const nav = html.slice(
      html.indexOf('aria-label="Site"'),
      html.indexOf("</nav>"),
    );
    expect(
      [...nav.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map(
        (m) => `${m[2]} ${m[1]}`,
      ),
    ).toEqual([
      "The Brain /",
      "Method /method",
      "Foundation /foundation",
      "Writing /writing",
      "Docs https://docs.rizom.ai",
    ]);
    // The code is in the footer, not the bar.
    expect(html).not.toContain("github.com");
    expect(html).toMatch(/<a href="\/#quickstart"[^>]*>Get started<\/a>/);
    expect(html).not.toContain('href="/brain');
    expect(html).not.toContain("Book an audit");
    expect(html).toContain('id="themeToggle"');
    expect(html).toContain('aria-label="Toggle color theme"');
    expect(html).toMatch(/<a href="\/"[^>]*aria-label="rizom.ai"/);
  });

  test("marks the current page and no other", () => {
    const writing = bar(renderChrome("/writing/an-essay"));
    expect(writing).toMatch(/href="\/writing"[^>]*aria-current="page"/);
    expect(writing.match(/aria-current="page"/g)).toHaveLength(1);
    expect(bar(renderChrome("/"))).toMatch(
      /href="\/"[^>]*aria-current="page">The Brain/,
    );
    expect(bar(renderChrome("/method"))).toMatch(
      /href="\/method"[^>]*aria-current="page">Method/,
    );
    expect(bar(renderChrome("/events"))).not.toContain('aria-current="page"');
  });

  test("generated essays and talks keep the Writing section and a way back", () => {
    for (const path of ["/essays", "/essays/one", "/talks/keynote"]) {
      const html = renderChrome(path);
      expect(bar(html)).toMatch(/href="\/writing"[^>]*aria-current="location"/);
      expect(html).toContain('data-room="foundation"');
      expect(html).toContain('href="/styles/writing.css"');
      expect(html).toContain('class="archive-return"><a href="/writing">');
    }
    expect(renderChrome("/talkshow")).not.toContain('class="archive-return"');
  });

  test("has no strip above it: rizom.ai is the Foundation's own site", () => {
    const html = renderChrome("/");
    expect(html).not.toContain('aria-label="Rizom sites"');
    expect(html).not.toContain('href="/network"');
  });

  test("keeps the platform's light on the page", () => {
    expect(renderChrome("/")).toContain('data-room="brain"');
  });
});

describe("the story shell", () => {
  test("the homepage stages its reading thread without a second, sticky drawing", () => {
    const html = renderChrome("/");
    expect(html).not.toContain("<figure");
    expect(html).toContain('class="chapters"');
    expect(html).toContain(
      'class="story brain-org" data-stage="0" data-stages="8"',
    );
    expect(html).toContain('class="rail"');
    expect(html).toContain('href="/styles/story.css"');
    expect(html).not.toContain('class="platform"');
    expect(html).not.toContain('src="/platform.js"');
    expect(html).not.toContain('href="/styles/platform.css"');
  });

  test("the brand is a named link with decorative, self-contained SVG masters", () => {
    const html = bar(renderChrome("/"));
    expect(html).toContain('src="/brand/wordmark.svg"');
    expect(html).toContain('src="/brand/wordmark-inverse.svg"');
    expect(html.match(/alt=""/g)).toHaveLength(2);
    expect(html).toContain('aria-label="rizom.ai"');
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
    expect(html).not.toContain('src="/platform.js"');
  });

  test("the footer has rizom.ai's two columns, the platform's and the Foundation's", () => {
    const html = renderChrome("/");
    const footer = html.slice(html.indexOf("<footer"));
    for (const heading of ["rizom.ai", "Rizom Foundation"]) {
      expect(footer).toContain(`>${heading}</div>`);
    }
    expect(footer).not.toContain(">rizom.work</div>");
    expect(footer).not.toContain("rizom.foundation");
    expect(footer).toMatch(/<a href="\/"[^>]*>The Brain<\/a>/);
    expect(footer).toMatch(
      /<a href="https:\/\/docs\.rizom\.ai"[^>]*>Documentation<\/a>/,
    );
    expect(footer).toMatch(
      /<a href="https:\/\/github\.com\/rizom-ai"[^>]*>GitHub ↗<\/a>/,
    );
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

// rizom.ai is the Foundation's site: it sends no one to the company.
describe("Rizom Work, not on rizom.ai", () => {
  test("no page's chrome links rizom.work, or a room for it here", () => {
    for (const path of ["/", "/writing", "/foundation", "/support"]) {
      const html = renderChrome(path);
      expect(html).not.toContain("rizom.work");
      expect(html).not.toMatch(/href="\/work/);
    }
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

  const footer = (html: string): string => html.slice(html.indexOf("<footer"));

  test("offers the monthly newsletter in the footer of every page, and promises no essays", () => {
    for (const path of ["/", "/essays/a-piece", "/writing", "/foundation"]) {
      const html = withSignup(path);
      expect(
        html.slice(html.indexOf("<main"), html.indexOf("</main>")),
      ).not.toContain('id="brain-signup"');
      expect(footer(html)).toContain(">Newsletter</div>");
      expect(footer(html)).toContain("The Rizom newsletter, once a month.");
      expect(footer(html)).toContain('id="brain-signup"');
      expect(html).not.toMatch(/essays? by email|next essay/i);
    }
  });
});
