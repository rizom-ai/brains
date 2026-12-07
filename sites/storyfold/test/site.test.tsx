/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import site, { SHOWCASE_ID } from "../src";

const siteInfo = {
  title: "Storyfold",
  description: "Presentations in layers, written as markdown.",
  copyright: "Storyfold",
  navigation: {
    primary: [{ label: "Storyfolds", href: "/storyfolds", priority: 20 }],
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

describe("@rizom/site-storyfold", () => {
  test("opens by playing the showcase storyfold, full screen", () => {
    expect(site.routes.map((route) => route.id)).toEqual(["home"]);
    expect(site.routes[0]).toMatchObject({
      path: "/",
      navigation: { show: false },
      sections: [
        {
          id: "showcase",
          template: "storyfold:storyfold-detail",
          dataQuery: { entityType: "storyfold", query: { id: SHOWCASE_ID } },
        },
      ],
    });
    expect(SHOWCASE_ID).toBe("how-to-use-storyfold");
  });

  test("lists the storyfolds in the menu, and keeps everything else out of it", () => {
    expect(site.entityDisplay["storyfold"]).toMatchObject({
      label: "Storyfold",
      pluralName: "storyfolds",
      navigation: { show: true, slot: "primary" },
    });
    for (const type of ["note", "link", "topic", "agent", "skill"])
      expect(site.entityDisplay[type]).toMatchObject({
        navigation: { show: false },
      });
  });

  test("frames every other page with the name, the menu and a way to try it", () => {
    const html = page("/storyfolds");
    expect(html).toContain('href="/"');
    expect(html).toContain("Storyfold");
    expect(html).toContain('href="/storyfolds" aria-current="page"');
    expect(html).toContain('href="/storyfold/new"');
    expect(html).toContain("<p>The page.</p>");
  });
});
