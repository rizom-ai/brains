/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import site, { SHOWCASE_ID } from "../src";

const siteInfo = {
  title: "Paperstage",
  description: "Presentations in layers, written as markdown.",
  copyright: "Paperstage",
  navigation: {
    primary: [{ label: "Paperstages", href: "/paperstages", priority: 20 }],
    secondary: [],
  },
};

function page(path: string): string {
  const Layout = site.layouts["default"];
  if (!Layout) throw new Error("no default layout");
  return render(
    <Layout
      sections={[<p key="body">The page.</p>]}
      title="A page"
      description=""
      path={path}
      siteInfo={siteInfo}
    />,
  );
}

describe("@rizom/site-paperstage", () => {
  test("opens by playing the showcase paperstage, full screen", () => {
    expect(site.routes.map((route) => route.id)).toEqual(["home", "ask"]);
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
    for (const type of ["note", "link", "topic", "agent", "skill"])
      expect(site.entityDisplay[type]).toMatchObject({
        navigation: { show: false },
      });
  });

  test("frames every other page with the name, the menu and a way to try it", () => {
    const html = page("/paperstages");
    expect(html).toContain('href="/"');
    expect(html).toContain("Paperstage");
    expect(html).toContain('href="/paperstages" aria-current="page"');
    expect(html).toContain('href="/paperstage/new"');
    expect(html).toContain("<p>The page.</p>");
  });
});

describe("the editor on a phone", () => {
  test("hides the site's bar, so the editor's own bar is the only one", () => {
    expect(site.themeOverride).toContain(
      "body:has(.ps-editor) .paperstage-bar { display: none; }",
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
