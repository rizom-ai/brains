/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import site from "../src";
import { barSlot } from "../src/site";
import { introSection } from "../src/about";
import type { SiteLayoutProps } from "@rizom/site";

const siteInfo = {
  title: "Paperstage",
  description: "Presentations in layers, written as markdown.",
  copyright: "Paperstage",
  navigation: {
    primary: [{ label: "Gallery", href: "/paperstages", priority: 20 }],
    secondary: [],
  },
};

function page(
  path: string,
  extra: Partial<Pick<SiteLayoutProps, "slots" | "copy">> = {},
): string {
  const Layout = site.layouts["default"];
  if (!Layout) throw new Error("no default layout");
  return render(
    <Layout
      sections={[<p key="body">The page.</p>]}
      title="A page"
      description=""
      path={path}
      siteInfo={siteInfo}
      {...extra}
    />,
  );
}

describe("@rizom/site-paperstage", () => {
  test("opens by playing the paperstage the brain marks as home, full screen", () => {
    expect(site.routes.map((route) => route.id)).toEqual([
      "home",
      "about",
      "pricing",
      "privacy",
      "not-found",
    ]);
    expect(site.routes[0]).toMatchObject({
      path: "/",
      navigation: { show: false },
      sections: [{ id: "showcase", template: "paperstage:paperstage-home" }],
    });
  });

  test("offers the gallery, About, Pricing and the library on GitHub under the home talk's ⋯", () => {
    expect(site.routes[0]?.sections?.[0]?.dataQuery).toEqual({
      query: {
        links: [
          { label: "All paperstages", href: "/paperstages" },
          { label: "About", href: "/about" },
          { label: "Pricing", href: "/pricing" },
          { label: "GitHub", href: "https://github.com/yeehaa123/paperstage" },
        ],
      },
    });
  });

  test("lists the paperstages in the menu as the Gallery, and publishes nothing else the brain keeps", () => {
    expect(site.entityDisplay["paperstage"]).toMatchObject({
      label: "Paperstage",
      pluralName: "paperstages",
      navigation: { show: true, label: "Gallery", slot: "primary" },
      index: { title: "Gallery — Paperstage" },
    });
    for (const type of [
      "note",
      "link",
      "topic",
      "agent",
      "summary",
      "skill",
      "newsletter",
    ])
      expect(site.entityDisplay[type]).toMatchObject({
        navigation: { show: false },
        pages: false,
      });
  });

  test("draws the one bar the brain's paperstage plugin offers, from the slot for the page it marks", () => {
    const asked: string[] = [];
    const slots: SiteLayoutProps["slots"] = {
      getSlot: (name) => {
        asked.push(name);
        return name.startsWith("paperstage-bar")
          ? [
              {
                pluginId: "paperstage-paste",
                render: () => <header className="ps-bar">{name}</header>,
              },
            ]
          : [];
      },
      hasSlot: (name) => name.startsWith("paperstage-bar"),
    };
    expect(page("/paperstages", { slots })).toContain(
      '<header class="ps-bar">paperstage-bar:gallery</header>',
    );
    expect(page("/paperstage/mine", { slots })).toContain(
      "paperstage-bar:mine</header>",
    );
    expect(page("/about", { slots })).toContain(
      '<header class="ps-bar">paperstage-bar</header>',
    );
    expect(page("/paperstages", { slots })).toContain("<p>The page.</p>");
    // No second bar of the site's own.
    expect(site.themeOverride).not.toContain("ps-editor__bar");
  });

  test("gives evidence its own control row on a phone, without hiding the page action", () => {
    expect(site.themeOverride).toContain(
      ".paperstage.is-live .ps-controls:has(.ps-extra button) { flex-wrap: wrap; }",
    );
    expect(site.themeOverride).toContain(
      ".ps-extra { order: 3; flex: 1 0 100%; justify-content: flex-start; }",
    );
  });

  test("draws no bar where a talk plays full screen, or in the editor, which wears its own", () => {
    expect(barSlot("/")).toBeUndefined();
    expect(barSlot("/paperstages/a-talk")).toBeUndefined();
    expect(barSlot("/write")).toBeUndefined();
    expect(barSlot("/about")).toBe("paperstage-bar");
    expect(barSlot("/paperstages")).toBe("paperstage-bar:gallery");
  });

  test("names the gallery Gallery in the footer, beside About", () => {
    const footer = /<footer[\s\S]*?<\/footer>/.exec(page("/about"))?.[0];
    expect(footer).toContain('<a href="/paperstages">Gallery</a>');
    expect(footer).not.toContain(">Paperstages<");
  });
});

describe("the icon", () => {
  test("is Paperstage's own: two sheets in the riso inks, overprinted where they meet", () => {
    const icon = site.staticAssets?.["/favicon.svg"] ?? "";
    expect(icon).toStartWith("<svg");
    for (const ink of ["#0078bf", "#ff48b0", "#23356b", "#f4f0e6"])
      expect(icon).toContain(ink);
  });
});

describe("the footer", () => {
  test("links the library on GitHub and on npm under Open source", () => {
    const footer = /<footer[\s\S]*?<\/footer>/.exec(page("/about"))?.[0] ?? "";
    const group = /aria-labelledby="foot-open-source"[\s\S]*?<\/nav>/.exec(
      footer,
    )?.[0];
    expect(group).toContain(
      '<a href="https://github.com/yeehaa123/paperstage">The library on GitHub</a>',
    );
    expect(group).toContain(
      '<a href="https://www.npmjs.com/package/paperstage">The library on npm</a>',
    );
    expect(site.layoutCopy).toMatchObject({
      content: { npm: "The library on npm" },
    });
  });

  test("credits the Rizom brain it is made with, a link to rizom.ai, in the brain's words", () => {
    expect(page("/about")).toMatch(
      /<a[^>]*href="https:\/\/rizom\.ai"[^>]*>Made with a Rizom brain<\/a>/,
    );
    expect(page("/about", { copy: { credit: "Built on Rizom" } })).toContain(
      ">Built on Rizom</a>",
    );
    expect(site.layoutCopy).toMatchObject({
      template: "paperstage-site:words",
      content: { credit: "Made with a Rizom brain" },
    });
  });

  test("holds the newsletter signup the brain offers, and none when it offers none", () => {
    const slots = (entries: string[]): SiteLayoutProps["slots"] => ({
      getSlot: (name) =>
        name === "footer-top"
          ? entries.map((text) => ({
              pluginId: "newsletter",
              render: () => <form>{text}</form>,
            }))
          : [],
      hasSlot: (name) => name === "footer-top" && entries.length > 0,
    });
    expect(page("/about", { slots: slots(["Subscribe"]) })).toContain(
      "<form>Subscribe</form>",
    );
    expect(page("/about", { slots: slots([]) })).not.toContain(
      "paperstage-signup",
    );
  });

  test("labels the signup's field in the brain's words", () => {
    expect(page("/about", { slots: signupSlots })).toContain(
      '<label class="paperstage-foot__h" for="newsletter-email">Paperstage news</label>',
    );
    expect(page("/about", { slots: signupSlots })).toContain(
      '<p class="paperstage-foot__line paperstage-foot__news-line">Now and then, when something new is on stage.</p>',
    );
    expect(
      page("/about", {
        slots: signupSlots,
        copy: { credit: "Made with a Rizom brain", signup: "Letters" },
      }),
    ).toContain(">Letters</label>");
    expect(site.layoutCopy).toMatchObject({
      content: { signup: "Paperstage news" },
    });
  });

  test("keeps the credit the brain wrote before the signup had words", () => {
    expect(page("/about", { copy: { credit: "Built on Rizom" } })).toContain(
      ">Built on Rizom</a>",
    );
    expect(
      page("/about", {
        slots: signupSlots,
        copy: { credit: "Built on Rizom" },
      }),
    ).toContain(">Paperstage news</label>");
    // Every word the footer gained reaches a brain that wrote only the credit.
    const footer = page("/about", { copy: { credit: "Built on Rizom" } });
    for (const words of [
      "Presentations in layers, written as markdown.",
      ">Open source<",
      ">The library on GitHub</a>",
      "© 2026 Paperstage",
    ])
      expect(footer).toContain(words);
  });

  test("is the mark and its line, the site's pages, open source, and the news", () => {
    const footer = /<footer[\s\S]*?<\/footer>/.exec(page("/about"))?.[0] ?? "";
    expect(footer).toContain(
      '<a class="paperstage-foot__mark" href="/">Paperstage</a><p class="paperstage-foot__line">Presentations in layers, written as markdown.</p>',
    );
    const links = [
      ...footer.matchAll(/<a[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g),
    ].map(([, href, text]) => `${text} ${href}`);
    expect(links).toEqual([
      "Paperstage /",
      "Gallery /paperstages",
      "Pricing /pricing",
      "Privacy /privacy",
      "About /about",
      "The library on GitHub https://github.com/yeehaa123/paperstage",
      "The library on npm https://www.npmjs.com/package/paperstage",
      "Rizom https://rizom.ai",
      "Made with a Rizom brain https://rizom.ai",
    ]);
    expect(footer).toContain('<a href="/about" aria-current="page">About</a>');
  });

  test("links the site's own pages, never the rest of the brain's menu", () => {
    const busy = {
      ...siteInfo,
      navigation: {
        primary: [
          { label: "Decks", href: "/decks", priority: 10 },
          { label: "Posts", href: "/posts", priority: 11 },
        ],
        secondary: [],
      },
    };
    const Layout = site.layouts["default"];
    if (!Layout) throw new Error("no default layout");
    const html = render(
      <Layout
        sections={[]}
        title=""
        description=""
        path="/about"
        siteInfo={busy}
      />,
    );
    expect(html).not.toContain("/decks");
    expect(html).not.toContain("/posts");
    expect(html).toContain('<a href="/pricing">Pricing</a>');
  });

  test("closes on the copyright and one credit, never the builder's Powered by", () => {
    const html = page("/about");
    expect(html).toContain(
      '<div class="paperstage-foot__base"><span>© 2026 Paperstage</span><a href="https://rizom.ai">Made with a Rizom brain</a></div>',
    );
    const Layout = site.layouts["default"];
    if (!Layout) throw new Error("no default layout");
    const fallback = render(
      <Layout
        sections={[]}
        title=""
        description=""
        path="/about"
        siteInfo={{ ...siteInfo, copyright: "Powered by Rizom" }}
      />,
    );
    expect(fallback).not.toContain("Powered by");
  });

  test("leaves the signup off Pricing, whose waitlist is its one email field", () => {
    expect(page("/about", { slots: signupSlots })).toContain(
      "paperstage-signup",
    );
    expect(page("/pricing", { slots: signupSlots })).not.toContain(
      "paperstage-signup",
    );
  });
});

const signupSlots: SiteLayoutProps["slots"] = {
  getSlot: (name) =>
    name === "footer-top"
      ? [{ pluginId: "newsletter", render: () => <form>Subscribe</form> }]
      : [],
  hasSlot: (name) => name === "footer-top",
};

describe("about", () => {
  test("opens with what paperstage is, who makes it and where its library lives, in the brain's words", () => {
    const about = site.routes.find((route) => route.id === "about");
    expect(about?.sections?.map((section) => section.id)).toEqual([
      "intro",
      "ask",
      "asked",
    ]);
    const intro = about?.sections?.[0];
    expect(intro?.template).toBe("paperstage-site:intro");
    expect(JSON.stringify(intro?.content)).toContain(
      "https://github.com/yeehaa123/paperstage",
    );
    const Intro = introSection.component;
    const html = render(
      <Intro
        heading="About"
        paragraphs={["One.", "Two."]}
        links={[{ label: "Library", href: "https://example.com" }]}
      />,
    );
    expect(html).toContain("<h1");
    expect(html).toContain("<p>One.</p><p>Two.</p>");
    // A paragraph links as markdown does, and nothing else in it is markup.
    expect(
      render(
        <Intro
          heading="About"
          paragraphs={[
            "Made by [yeehaa](https://yeehaa.io) <b>, on [the site](/).",
            "[bad](javascript:alert(1))",
          ]}
          links={[]}
        />,
      ),
    ).toContain(
      '<p>Made by <a href="https://yeehaa.io">yeehaa</a> &lt;b&gt;, on <a href="/">the site</a>.</p><p>[bad](javascript:alert(1))</p>',
    );
    expect(html).toContain('<a href="https://example.com">Library</a>');
  });
});

describe("the missing page", () => {
  test("answers unknown paths on the paper: Nothing here, and the gallery as the way on", () => {
    const missing = site.routes.find((route) => route.path === "/404");
    expect(missing?.navigation?.show).toBe(false);
    expect(missing?.sections).toEqual([
      {
        id: "missing",
        template: "paperstage-site:not-found",
        content: {
          heading: "Nothing here",
          text: "This address names no page. The gallery has every paperstage.",
          button: "Go to the gallery",
        },
      },
    ]);
    expect(barSlot("/404")).toBe("paperstage-bar");
  });

  test("draws a serif title, its line and a secondary button to the gallery", async () => {
    const { NotFound } = await import("../src/missing");
    expect(
      render(
        <NotFound
          heading="Nothing here"
          text="No page."
          button="Go to the gallery"
        />,
      ),
    ).toBe(
      '<section class="ps-missing"><h1>Nothing here</h1><p>No page.</p><a class="ps-btn ps-btn--secondary" href="/paperstages">Go to the gallery</a></section>',
    );
  });
});

describe("one look on the site's pages", () => {
  test("on a touch screen the footer's links take a finger: 44px", async () => {
    const { layoutCSS } = await import("../src/site");
    const coarse =
      /@media \(pointer: coarse\) \{([\s\S]*?)\n\}/.exec(layoutCSS)?.[1] ?? "";
    expect(coarse).toContain(
      ".paperstage-foot__links a, .paperstage-foot__base a, .paperstage-foot__mark",
    );
    expect(coarse).toContain("min-height: 2.75rem");
  });

  test("About's links and the footer are not mono", async () => {
    const { aboutCSS } = await import("../src/about");
    const { layoutCSS } = await import("../src/site");
    expect(aboutCSS).not.toContain("--font-mono");
    expect(layoutCSS).not.toContain("--font-mono");
  });

  test("the footer's signup is the paper's field and a secondary button, in sans", async () => {
    const { layoutCSS } = await import("../src/site");
    const rule = (selector: string): string =>
      layoutCSS.match(
        new RegExp(`${selector.replace(/[.[\]"()]/g, "\\$&")} \\{([^}]*)\\}`),
      )?.[1] ?? "";
    const field = rule('.paperstage-signup input[type="email"]');
    // The strong line falls back to the ink at 24%, as the paper draws it.
    expect(field).toContain(
      "border: 1px solid var(--ps-line-strong, color-mix(in srgb, var(--color-text) 24%, transparent))",
    );
    const button = rule('.paperstage-signup button[type="submit"]');
    expect(field).toContain("background: var(--ps-field");
    expect(field).toContain("border-radius: var(--ps-r-control");
    expect(field).toContain("font: 500 1rem/1.35 var(--ps-sans");
    // Secondary, not a second primary: paper with a line, never the accent.
    expect(button).toContain("background: var(--ps-field");
    expect(button).toContain("border: 1px solid var(--ps-line-strong");
    expect(button).toContain("text-transform: none");
    expect(button).not.toContain("accent");
    expect(button).toContain("font: 600 0.95rem/1 var(--ps-sans");
    // The plugin's own mono, uppercase title gives way to the site's label.
    expect(rule(".paperstage-signup .newsletter-signup-form > span")).toContain(
      "display: none",
    );
  });

  test("Stagehand's box is a card with the one field: no offset shadow, no tilt", async () => {
    const { askCSS } = await import("../src/ask");
    expect(askCSS).not.toMatch(/box-shadow: [0-9.]+rem [0-9.]+rem 0/);
    expect(askCSS).not.toContain("rotate:");
    expect(askCSS).toMatch(/\.ps-ask__sheet \{[^}]*border-radius: 14px;/);
    expect(askCSS).toMatch(/\.ps-ask__composer \{[^}]*border-radius: 10px;/);
    expect(askCSS).toMatch(
      /\.ps-ask__composer:focus-within \{[^}]*border-color: var\(--color-accent\)/,
    );
  });
});

describe("the site as the brain loads it", () => {
  test("passes the site definition's own checks", async () => {
    const { siteDefinitionSchema } = await import("@rizom/site/internal");
    const parsed = siteDefinitionSchema.safeParse(site);
    expect(parsed.error?.issues ?? []).toEqual([]);
  });
});
