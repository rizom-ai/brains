/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import site, { SHOWCASE_ID } from "../src";
import { introSection } from "../src/about";
import type { SiteLayoutProps } from "@rizom/site";

const siteInfo = {
  title: "Paperstage",
  description: "Presentations in layers, written as markdown.",
  copyright: "Paperstage",
  navigation: {
    primary: [{ label: "Paperstages", href: "/paperstages", priority: 20 }],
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
  test("opens by playing the showcase paperstage, full screen", () => {
    expect(site.routes.map((route) => route.id)).toEqual(["home", "about"]);
    expect(site.routes[0]).toMatchObject({
      path: "/",
      navigation: { show: false },
      sections: [
        {
          id: "showcase",
          template: "paperstage:paperstage-detail",
          dataQuery: { entityType: "paperstage", query: { id: SHOWCASE_ID } },
        },
      ],
    });
    expect(SHOWCASE_ID).toBe("how-to-use-paperstage");
  });

  test("lists the paperstages in the menu, and keeps everything else out of it", () => {
    expect(site.entityDisplay["paperstage"]).toMatchObject({
      label: "Paperstage",
      pluralName: "paperstages",
      navigation: { show: true, slot: "primary" },
    });
    for (const type of [
      "note",
      "link",
      "topic",
      "agent",
      "skill",
      "newsletter",
    ])
      expect(site.entityDisplay[type]).toMatchObject({
        navigation: { show: false },
      });
  });

  test("frames every other page with the site's one bar: home, the gallery, My paperstages and Write one", () => {
    const html = page("/paperstages");
    expect(html).toContain(
      '<header class="ps-editor__bar"><a class="ps-editor__home" href="/">Paperstage</a><nav class="ps-editor__nav" aria-label="Paperstage"><a href="/paperstages" aria-current="page">Gallery</a><a href="/paperstage/mine"><span class="ps-editor__long">My paperstages</span><span class="ps-editor__short">Mine</span></a><a class="ps-editor__try" href="/write">Write one</a></nav></header>',
    );
    expect(html).toContain("<p>The page.</p>");
    // About stays in the footer's menu.
    const about = page("/about");
    expect(about).not.toContain('aria-current="page">Gallery');
    expect(about).toMatch(/<footer[\s\S]*href="\/paperstages"/);
  });

  test("draws the bar as the paperstage pages do, from the theme's tokens", () => {
    for (const rule of [
      ".ps-editor__bar {",
      ".ps-editor__home {",
      ".ps-editor__nav {",
      ".ps-editor__nav .ps-editor__try {",
    ])
      expect(site.themeOverride).toContain(rule);
  });
});

describe("the editor on a phone", () => {
  test("hides the site's bar, so the editor's own bar is the only one", () => {
    expect(site.themeOverride).toContain(
      "body:has(.ps-editor) .paperstage-site > .ps-editor__bar { display: none; }",
    );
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
  test("credits the Rizom brain it is made with, a link to rizom.ai, in the brain's words", () => {
    expect(page("/about")).toMatch(
      /<a[^>]*href="https:\/\/rizom\.ai"[^>]*>Made with a Rizom brain<\/a>/,
    );
    expect(page("/about", { copy: { credit: "Built on Rizom" } })).toContain(
      ">Built on Rizom</a>",
    );
    expect(site.layoutCopy).toMatchObject({
      template: "paperstage:words",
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
});

describe("about", () => {
  test("opens with what paperstage is, who makes it and where its library lives, in the brain's words", () => {
    const about = site.routes.find((route) => route.id === "about");
    expect(about?.sections?.map((section) => section.id)).toEqual([
      "intro",
      "ask",
      "asked",
    ]);
    const intro = about?.sections?.[0];
    expect(intro?.template).toBe("paperstage:intro");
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

describe("the footer's menu", () => {
  test("keeps the site's menu, About included, on every size", () => {
    const footer = /<footer[\s\S]*?<\/footer>/.exec(page("/paperstages"))?.[0];
    expect(footer).toMatch(
      /<nav class="paperstage-foot-nav" aria-label="Site">[\s\S]*href="\/paperstages"/,
    );
    expect(site.themeOverride).toContain(
      ".paperstage-foot-nav { display: flex;",
    );
  });
});
