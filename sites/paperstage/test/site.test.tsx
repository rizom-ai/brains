/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import site, { SHOWCASE_ID } from "../src";
import { barSlot } from "../src/site";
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
    expect(site.routes.map((route) => route.id)).toEqual([
      "home",
      "about",
      "pricing",
    ]);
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

describe("one look on the site's pages", () => {
  test("About's links and the footer are not mono", async () => {
    const { aboutCSS } = await import("../src/about");
    const { layoutCSS } = await import("../src/site");
    expect(aboutCSS).not.toContain("--font-mono");
    expect(layoutCSS).not.toContain("--font-mono");
  });

  test("the footer's signup has the control corner", async () => {
    const { layoutCSS } = await import("../src/site");
    expect(layoutCSS).toContain(
      ".paperstage-signup :is(button, input) { border-radius: 10px; }",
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
