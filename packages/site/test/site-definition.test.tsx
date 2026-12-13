/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import {
  defineSection,
  defineSite,
  languagePath,
  sectionGroup,
  z,
} from "../src";

const hero = defineSection(
  z.object({ heading: z.string(), introduction: z.string() }),
  ({ heading, introduction }) => (
    <section>
      <h1>{heading}</h1>
      <p>{introduction}</p>
    </section>
  ),
  { title: "Hero", description: "Site introduction" },
);

function readingSite(): ReturnType<typeof defineSite> {
  return defineSite({
    layouts: {
      default: ({ title, sections }) => (
        <html>
          <head>
            <title>{title}</title>
          </head>
          <body>{sections}</body>
        </html>
      ),
    },
    routes: [
      {
        id: "home",
        path: "/",
        title: "Reading library",
        sections: [{ id: "hero", template: "library:hero" }],
      },
    ],
    sections: [sectionGroup("library", { hero })],
    content: {
      library: {
        hero: {
          heading: "Read with intention",
          introduction: "A durable collection.",
        },
      },
    },
    entityDisplay: {
      bookmark: { label: "Bookmark", pageSize: 12 },
    },
    themeOverride: ".hero { max-width: 48rem; }",
    headScripts: ["<script>globalThis.siteReady = true</script>"],
    staticAssets: { "robots.txt": "User-agent: *\nAllow: /\n" },
  });
}

describe("defineSite", () => {
  test("validates every stable field and binds initial section content", () => {
    const site = readingSite();
    const section = site.routes[0]?.sections?.[0];

    expect(section?.template).toBe("library:hero");
    expect(section?.content).toEqual({
      heading: "Read with intention",
      introduction: "A durable collection.",
    });
    expect(site.themeOverride).toContain("max-width");
    expect(site.headScripts).toHaveLength(1);
    expect(site.staticAssets?.["robots.txt"]).toContain("Allow");
  });

  test("lets a site name the entity types an answer may cite", () => {
    const site = defineSite({
      ...readingSite(),
      entityDisplay: {
        bookmark: { label: "Bookmark", citable: true },
        tag: { label: "Tag" },
        note: { label: "Note", citable: false },
      },
    });
    expect(site.entityDisplay["bookmark"]?.citable).toBe(true);
    expect(site.entityDisplay["tag"]?.citable).toBeUndefined();
    expect(site.entityDisplay["note"]?.citable).toBe(false);
  });

  test("rejects content that diverges from its section schema", () => {
    expect(() =>
      defineSite({
        ...readingSite(),
        content: {
          library: {
            hero: { heading: "Missing introduction" },
          },
        },
      }),
    ).toThrow("library:hero");
  });

  test("rejects a dotted section template and names the colon spelling", () => {
    const site = readingSite();

    expect(() =>
      defineSite({
        ...site,
        routes: [
          {
            id: "home",
            path: "/",
            title: "Reading library",
            sections: [{ id: "hero", template: "library.hero" }],
          },
        ],
      }),
    ).toThrow(/library\.hero.*is written.*library:hero/);
  });

  test("checks placement against local groups and lists the available names", () => {
    const place = (template: string): void => {
      defineSite({
        ...readingSite(),
        routes: [
          { id: "home", path: "/", sections: [{ id: "hero", template }] },
        ],
      });
    };
    expect(() => place("library:herro")).toThrow(/library:herro.*library:hero/);
    expect(() => place("library:toString")).toThrow(/Unknown section template/);
    expect(() => place("hero")).toThrow(/namespace:name/);
  });

  test("accepts a plugin template in its own namespace once declared", () => {
    const place = (
      template: string,
      externalTemplates?: string[],
    ): ReturnType<typeof defineSite> =>
      defineSite({
        ...readingSite(),
        ...(externalTemplates ? { externalTemplates } : {}),
        routes: [
          {
            id: "home",
            path: "/",
            sections: [{ id: "shelf", template, dataQuery: {} }],
          },
        ],
      });

    // The library plugin's own template shares the site's namespace.
    expect(
      place("library:library-detail", ["library:library-detail"]).routes[0]
        ?.sections?.[0]?.template,
    ).toBe("library:library-detail");
    // Undeclared, it reads as a misspelled local section.
    expect(() => place("library:library-detail")).toThrow(
      /Unknown section template \\"library:library-detail\\"/,
    );
    // A declaration covers exactly what it names, so a typo still fails.
    expect(() =>
      place("library:library-detial", ["library:library-detail"]),
    ).toThrow(/Unknown section template \\"library:library-detial\\"/);
  });

  test("rejects an external template that is not namespace:name or is the site's own", () => {
    const declare = (externalTemplates: string[]): void => {
      defineSite({ ...readingSite(), externalTemplates });
    };

    expect(() => declare(["library-detail"])).toThrow(/namespace:name/);
    expect(() => declare(["library:hero"])).toThrow(
      /library:hero\\" is one of the site's own sections/,
    );
  });

  test("places plugin templates as they are, with no content of their own", () => {
    const site = defineSite({
      ...readingSite(),
      routes: [
        {
          id: "home",
          path: "/",
          title: "Reading library",
          sections: [
            { id: "hero", template: "library:hero" },
            { id: "docs", template: "docs:doc-list", dataQuery: {} },
          ],
        },
      ],
    });
    const docs = site.routes[0]?.sections?.[1];

    expect(docs?.template).toBe("docs:doc-list");
    expect(docs?.content).toBeUndefined();
  });

  test("keeps the content a placed section already carries", () => {
    const own = { heading: "Own copy", introduction: "Placed here." };
    const site = defineSite({
      ...readingSite(),
      routes: [
        {
          id: "home",
          path: "/",
          title: "Reading library",
          sections: [{ id: "hero", template: "library:hero", content: own }],
        },
      ],
    });

    expect(site.routes[0]?.sections?.[0]?.content).toEqual(own);
  });

  test("rejects embedded runtime plugins from the stable definition", () => {
    const legacySite = Object.assign({}, readingSite(), {
      plugin: () => ({ id: "legacy" }),
    });

    expect(() => defineSite(legacySite)).toThrow("Unrecognized key");
  });
});

describe("defineSite languages", () => {
  test("a site declares its languages once, the first one its default", () => {
    const site = defineSite({ ...readingSite(), languages: ["en", "zh-TW"] });
    expect(site.languages).toEqual(["en", "zh-TW"]);
    expect(readingSite().languages).toBeUndefined();
  });

  test("rejects a language that is not a language tag", () => {
    expect(() =>
      defineSite({
        ...readingSite(),
        languages: ["en", "traditional chinese"],
      }),
    ).toThrow("language tag");
  });

  test("rejects a language declared twice, whatever its case", () => {
    expect(() =>
      defineSite({ ...readingSite(), languages: ["en", "zh-TW", "zh-tw"] }),
    ).toThrow("declared twice");
  });

  test("rejects a route under another language's path", () => {
    expect(() =>
      defineSite({
        ...readingSite(),
        languages: ["en", "zh-TW"],
        routes: [
          ...readingSite().routes,
          { id: "about", path: "/zh-tw/about", sections: [] },
        ],
      }),
    ).toThrow("/zh-tw");
  });
});

describe("languagePath", () => {
  test("keeps the default language at the route's own path", () => {
    expect(languagePath("en", "en", "/about")).toBe("/about");
    expect(languagePath("EN", "en", "/")).toBe("/");
  });

  test("puts every other language under its lowercased tag", () => {
    expect(languagePath("zh-TW", "en", "/")).toBe("/zh-tw");
    expect(languagePath("zh-TW", "en", "/about/team")).toBe(
      "/zh-tw/about/team",
    );
  });
});

describe("route translations", () => {
  test("a route carries its title, description and navigation label in another language", () => {
    const site = defineSite({
      ...readingSite(),
      languages: ["en", "zh-TW"],
      routes: [
        {
          ...readingSite().routes[0],
          id: "home",
          path: "/",
          translations: {
            "zh-TW": {
              title: "閱讀圖書館",
              description: "一個長久的收藏",
              navigationLabel: "首頁",
            },
          },
        },
      ],
    });

    expect(site.routes[0]?.translations?.["zh-TW"]?.navigationLabel).toBe(
      "首頁",
    );
  });

  test("rejects a translation keyed by something that is not a language tag", () => {
    expect(() =>
      defineSite({
        ...readingSite(),
        routes: [
          {
            id: "home",
            path: "/",
            translations: { "traditional chinese": { title: "首頁" } },
          },
        ],
      }),
    ).toThrow("language tag");
  });
});
