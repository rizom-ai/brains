import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { createReactBuilder as createActualReactBuilder } from "../../src/lib/react-builder";
import type { RendererTestSourceContext as BuildContext } from "../test-helpers";
import type { SiteViewTemplate } from "../../src/lib/site-view-template";
import {
  PageLanguageContext,
  type RouteDefinition,
  type SiteLayoutInfo,
} from "@brains/site-composition";
import { createSilentLogger } from "@brains/test-utils";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import { promises as fs, mkdtempSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { createElement as h, useContext, type ReactElement } from "react";
import { MockCSSProcessor } from "../mocks/mock-css-processor";
import { prepareRendererTestContext, TestLayout } from "../test-helpers";
import {
  UISlotRegistry,
  type LayoutComponent,
  type LayoutSlots,
} from "@brains/site-engine";

const titlePropsSchema = z.object({ title: z.string() });
const contentPropsSchema = z.object({ content: z.string() });

function createReactBuilder(
  options: Parameters<typeof createActualReactBuilder>[0],
): {
  build(
    context: BuildContext,
    onProgress: Parameters<
      ReturnType<typeof createActualReactBuilder>["build"]
    >[1],
  ): Promise<void>;
  clean(): Promise<void>;
} {
  const builder = createActualReactBuilder(options);
  return {
    build: async (context, onProgress): Promise<void> => {
      await builder.build(
        await prepareRendererTestContext(context),
        onProgress,
        new AbortController().signal,
      );
    },
    clean: () => builder.clean(),
  };
}

describe("ReactBuilder", () => {
  let testDir: string;
  let outputDir: string;
  let workingDir: string;
  let logger: ReturnType<typeof createSilentLogger>;

  beforeEach(async () => {
    // Create temporary directories for testing
    testDir = mkdtempSync(join(tmpdir(), "react-builder-test-"));
    outputDir = join(testDir, "output");
    workingDir = join(testDir, "working");
    logger = createSilentLogger();
  });

  afterEach(async () => {
    // Clean up test directories
    try {
      await fs.rm(testDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  it("should build a simple route", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });

    // Create the test component without relying on a JSX transform.
    const TestComponent = (props: Record<string, unknown>): ReactElement => {
      const { title } = titlePropsSchema.parse(props);
      return h("div", {}, title);
    };

    // Create mock view registry
    const viewRegistry = {
      getViewTemplate: (name: string): SiteViewTemplate | undefined => {
        if (name === "test") {
          return {
            name: "test",
            schema: z.object({ title: z.string() }),
            pluginId: "test-plugin",
            renderers: { web: TestComponent },
          };
        }
        return undefined;
      },
      registerRoute: (): void => {},
      getRoute: (): undefined => undefined,
      listRoutes: (): RouteDefinition[] => [],
      registerViewTemplate: (): void => {},
      listViewTemplates: (): SiteViewTemplate[] => [],
      validateViewTemplate: (): boolean => true,
      getRenderer: (): undefined => undefined,
      hasRenderer: (): boolean => false,
      listFormats: (): string[] => [],
    };

    const buildContext: BuildContext = {
      routes: [
        {
          id: "test",
          path: "/",
          title: "Test Page",
          description: "Test Description",
          layout: "default",
          sections: [
            {
              id: "test-section",
              template: "test",
              content: { title: "Hello World" },
            },
          ],
        },
      ],
      getViewTemplate: (name: string) => viewRegistry.getViewTemplate(name),
      siteConfig: {
        title: "Test Site",
        description: "Test Site Description",
      },
      getContent: async (_route, section) => section.content ?? null,
      layouts: { default: TestLayout },
      getSiteLayoutInfo: async () => ({
        title: "Test Site",
        description: "Test Site Description",
        navigation: {
          primary: [],
          secondary: [],
        },
        copyright: "© 2025 Test Site. All rights reserved.",
      }),
    };

    await builder.build(buildContext, () => {});

    // Check that output files were created
    const indexPath = join(outputDir, "index.html");
    const exists = await fs
      .access(indexPath)
      .then(() => true)
      .catch(() => false);
    expect(exists).toBe(true);

    // Check HTML content
    const html = await fs.readFile(indexPath, "utf-8");
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("Hello World");
  });

  it("versions the final stylesheet, page styles and global scripts by their served bytes", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });
    const build = async (source: string): Promise<string> => {
      await builder.build(
        {
          routes: [
            {
              id: "home",
              path: "/",
              title: "Site",
              description: "Home",
              layout: "default",
              sections: [],
            },
          ],
          siteConfig: { title: "Site", description: "Home" },
          getViewTemplate: () => undefined,
          getContent: async () => null,
          getSiteLayoutInfo: async () => ({
            title: "Site",
            description: "Home",
            copyright: "Site",
            navigation: { primary: [], secondary: [] },
          }),
          layouts: { default: () => h("a", { href: "/page.css" }, "Download") },
          themeCSS:
            '@import url("https://example.org/font.css");\nbody { color: blue; }',
          headScripts: [
            '<link rel="stylesheet" href="/page.css">',
            '<link rel="preload" as="script" href="/boot.js">',
            '<script defer src="/boot.js"></script>',
            '<script src="/boot.js?v=own"></script>',
            '<script src="https://example.org/boot.js"></script>',
            '<script>const text = \'<link rel="stylesheet" href="/page.css">\';</script>',
          ],
          staticAssets: { "/boot.js": source, "page.css": "p{color:red}" },
        },
        () => {},
      );
      return fs.readFile(join(outputDir, "index.html"), "utf8");
    };
    const first = await build("one()");
    const second = await build("two()");
    const css = await fs.readFile(join(outputDir, "styles/main.css"), "utf8");
    for (const html of [first, second]) {
      expect(html).toContain(
        `/styles/main.css?v=${sha256Hex(css).slice(0, 12)}`,
      );
      expect(html).toContain(
        `/page.css?v=${sha256Hex("p{color:red}").slice(0, 12)}`,
      );
      expect(html).toContain('href="/page.css">Download');
      expect(html).toContain('src="/boot.js?v=own"');
      expect(html).toContain('src="https://example.org/boot.js"');
      expect(html).toContain(
        `const text = '<link rel="stylesheet" href="/page.css">'`,
      );
    }
    const before = `/boot.js?v=${sha256Hex("one()").slice(0, 12)}`;
    const after = `/boot.js?v=${sha256Hex("two()").slice(0, 12)}`;
    expect(first).toContain(`src="${before}"`);
    expect(second).not.toContain(before);
    expect(second).toContain(`src="${after}"`);
    expect(second).toContain(`href="${after}"`);
  });

  it("writes each page's language into <html lang>", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });
    const TestComponent = (props: Record<string, unknown>): ReactElement =>
      h("div", {}, titlePropsSchema.parse(props).title);
    const page = (
      id: string,
      path: string,
      language: string | undefined,
    ): BuildContext["routes"][number] => ({
      id,
      path,
      ...(language !== undefined && { language }),
      title: "Page",
      description: "Page",
      layout: "default",
      sections: [{ id: "s", template: "test", content: { title: id } }],
    });

    await builder.build(
      {
        routes: [page("home", "/", undefined), page("zh", "/zh-tw", "zh-TW")],
        getViewTemplate: (name: string): SiteViewTemplate | undefined =>
          name === "test"
            ? {
                name: "test",
                schema: titlePropsSchema,
                pluginId: "test-plugin",
                renderers: { web: TestComponent },
              }
            : undefined,
        siteConfig: { title: "Test Site", description: "Test" },
        getContent: async (_route, section) => section.content ?? null,
        layouts: { default: TestLayout },
        getSiteLayoutInfo: async () => ({
          title: "Test Site",
          description: "Test",
          navigation: { primary: [], secondary: [] },
          copyright: "©",
        }),
      },
      () => {},
    );

    const english = await fs.readFile(join(outputDir, "index.html"), "utf-8");
    const chinese = await fs.readFile(
      join(outputDir, "zh-tw/index.html"),
      "utf-8",
    );
    expect(english).toContain('<html lang="en"');
    expect(chinese).toContain('<html lang="zh-TW"');
  });

  it("links each page to its other languages and hands the layout its language, versions and navigation", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });
    const TestComponent = (props: Record<string, unknown>): ReactElement =>
      h("div", {}, titlePropsSchema.parse(props).title);
    const LanguageLayout: LayoutComponent = ({
      sections,
      language,
      alternates,
      siteInfo,
    }) =>
      h(
        "main",
        { "data-language": language },
        h(
          "nav",
          null,
          ...(alternates ?? []).map((alternate) =>
            h(
              "a",
              { key: alternate.language, href: alternate.path },
              alternate.language,
            ),
          ),
          ...siteInfo.navigation.primary.map((item) =>
            h("a", { key: item.href, href: item.href }, item.label),
          ),
        ),
        sections,
      );
    const versions = [
      { language: "en", path: "/" },
      { language: "zh-TW", path: "/zh-tw" },
    ];
    const page = (
      id: string,
      path: string,
      language: string,
      siteNavigation?: SiteLayoutInfo["navigation"],
    ): BuildContext["routes"][number] => ({
      id,
      path,
      language,
      alternates: versions,
      ...(siteNavigation && { siteNavigation }),
      title: "Page",
      description: "Page",
      layout: "default",
      sections: [{ id: "s", template: "test", content: { title: id } }],
    });

    await builder.build(
      {
        routes: [
          page("home", "/", "en"),
          page("zh", "/zh-tw", "zh-TW", {
            primary: [{ label: "首頁", href: "/zh-tw", priority: 10 }],
            secondary: [],
          }),
        ],
        siteUrl: "https://site.example",
        getViewTemplate: (name: string): SiteViewTemplate | undefined =>
          name === "test"
            ? {
                name: "test",
                schema: titlePropsSchema,
                pluginId: "test-plugin",
                renderers: { web: TestComponent },
              }
            : undefined,
        siteConfig: { title: "Test Site", description: "Test" },
        getContent: async (_route, section) => section.content ?? null,
        layouts: { default: LanguageLayout },
        getSiteLayoutInfo: async () => ({
          title: "Test Site",
          description: "Test",
          navigation: {
            primary: [{ label: "Home", href: "/", priority: 10 }],
            secondary: [],
          },
          copyright: "©",
        }),
      },
      () => {},
    );

    const english = await fs.readFile(join(outputDir, "index.html"), "utf-8");
    const chinese = await fs.readFile(
      join(outputDir, "zh-tw/index.html"),
      "utf-8",
    );
    for (const html of [english, chinese]) {
      expect(html).toContain(
        '<link rel="alternate" hreflang="en" href="https://site.example/">',
      );
      expect(html).toContain(
        '<link rel="alternate" hreflang="zh-TW" href="https://site.example/zh-tw">',
      );
      expect(html).toContain(
        '<link rel="alternate" hreflang="x-default" href="https://site.example/">',
      );
      expect(html).toContain('<a href="/zh-tw">zh-TW</a>');
    }
    expect(english).toContain('data-language="en"');
    expect(english).toContain('<a href="/">Home</a>');
    expect(chinese).toContain('data-language="zh-TW"');
    expect(chinese).toContain('<a href="/zh-tw">首頁</a>');
    expect(chinese).not.toContain(">Home</a>");
  });

  it("dresses a translated page in the site's chrome for its language", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });
    const TestComponent = (props: Record<string, unknown>): ReactElement =>
      h("div", {}, titlePropsSchema.parse(props).title);
    const ChromeLayout: LayoutComponent = ({ sections, siteInfo }) =>
      h(
        "main",
        null,
        h("a", { href: siteInfo.cta?.buttonLink }, siteInfo.cta?.buttonText),
        sections,
        h("footer", null, siteInfo.copyright),
      );
    const page = (
      id: string,
      path: string,
      language: string,
      siteTranslation?: {
        copyright: string;
        cta: { heading: string; buttonText: string; buttonLink: string };
      },
    ): BuildContext["routes"][number] => ({
      id,
      path,
      language,
      ...(siteTranslation && { siteTranslation }),
      title: "",
      description: "",
      layout: "default",
      sections: [{ id: "s", template: "test", content: { title: id } }],
    });

    await builder.build(
      {
        routes: [
          page("home", "/", "en"),
          page("zh", "/zh-tw", "zh-TW", {
            copyright: "©2026 第四",
            cta: {
              heading: "開始",
              buttonText: "聊聊吧",
              buttonLink: "mailto:nihao.fourth@gmail.com",
            },
          }),
        ],
        getViewTemplate: (name: string): SiteViewTemplate | undefined =>
          name === "test"
            ? {
                name: "test",
                schema: titlePropsSchema,
                pluginId: "test-plugin",
                renderers: { web: TestComponent },
              }
            : undefined,
        siteConfig: { title: "The Fourth", description: "Brand consultancy" },
        getContent: async (_route, section) => section.content ?? null,
        layouts: { default: ChromeLayout },
        getSiteLayoutInfo: async () => ({
          title: "The Fourth",
          description: "Brand consultancy",
          navigation: { primary: [], secondary: [] },
          copyright: "©2026 The Fourth",
          cta: {
            heading: "Start",
            buttonText: "Let’s talk",
            buttonLink: "mailto:nihao.fourth@gmail.com",
          },
        }),
      },
      () => {},
    );

    const english = await fs.readFile(join(outputDir, "index.html"), "utf-8");
    const chinese = await fs.readFile(
      join(outputDir, "zh-tw/index.html"),
      "utf-8",
    );
    expect(english).toContain("Let’s talk</a>");
    expect(english).toContain("<footer>©2026 The Fourth</footer>");
    expect(chinese).toContain("聊聊吧</a>");
    expect(chinese).toContain("<footer>©2026 第四</footer>");
    // The site's own title stands where the translation gives none.
    expect(chinese).toContain("<title>The Fourth</title>");
  });

  it("tells the page's sections the language they are drawn in", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });
    const LanguageAware = (): ReactElement =>
      h("p", null, `drawn in ${useContext(PageLanguageContext) ?? "?"}`);

    await builder.build(
      {
        routes: ["en", "zh-TW"].map((language) => ({
          id: language,
          path: language === "en" ? "/" : "/zh-tw",
          language,
          title: "Page",
          description: "Page",
          layout: "default",
          sections: [{ id: "s", template: "aware", content: {} }],
        })),
        getViewTemplate: (name: string): SiteViewTemplate | undefined =>
          name === "aware"
            ? {
                name: "aware",
                schema: z.object({}),
                pluginId: "test-plugin",
                renderers: { web: LanguageAware },
              }
            : undefined,
        siteConfig: { title: "Test Site", description: "Test" },
        getContent: async (_route, section) => section.content ?? null,
        layouts: { default: TestLayout },
        getSiteLayoutInfo: async () => ({
          title: "Test Site",
          description: "Test",
          navigation: { primary: [], secondary: [] },
          copyright: "©",
        }),
      },
      () => {},
    );

    expect(await fs.readFile(join(outputDir, "index.html"), "utf-8")).toContain(
      "<p>drawn in en</p>",
    );
    expect(
      await fs.readFile(join(outputDir, "zh-tw/index.html"), "utf-8"),
    ).toContain("<p>drawn in zh-TW</p>");
  });

  it("writes no language links for a page built in one language", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });
    const TestComponent = (props: Record<string, unknown>): ReactElement =>
      h("div", {}, titlePropsSchema.parse(props).title);

    await builder.build(
      {
        routes: [
          {
            id: "home",
            path: "/",
            language: "en",
            alternates: [{ language: "en", path: "/" }],
            title: "Page",
            description: "Page",
            layout: "default",
            sections: [{ id: "s", template: "test", content: { title: "x" } }],
          },
        ],
        siteUrl: "https://site.example",
        getViewTemplate: (name: string): SiteViewTemplate | undefined =>
          name === "test"
            ? {
                name: "test",
                schema: titlePropsSchema,
                pluginId: "test-plugin",
                renderers: { web: TestComponent },
              }
            : undefined,
        siteConfig: { title: "Test Site", description: "Test" },
        getContent: async (_route, section) => section.content ?? null,
        layouts: { default: TestLayout },
        getSiteLayoutInfo: async () => ({
          title: "Test Site",
          description: "Test",
          navigation: { primary: [], secondary: [] },
          copyright: "©",
        }),
      },
      () => {},
    );

    const html = await fs.readFile(join(outputDir, "index.html"), "utf-8");
    expect(html).not.toContain("hreflang");
  });

  it("names each page's address in full, home included, as its canonical and its og:url", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });
    const TestComponent = (props: Record<string, unknown>): ReactElement =>
      h("div", {}, titlePropsSchema.parse(props).title);
    const route = (id: string, path: string): RouteDefinition => ({
      id,
      path,
      title: "Page",
      description: "Page",
      layout: "default",
      sections: [{ id: "s", template: "test", content: { title: "x" } }],
    });

    await builder.build(
      {
        routes: [route("home", "/"), route("about", "/about")],
        siteUrl: "https://site.example/",
        getViewTemplate: (name: string): SiteViewTemplate | undefined =>
          name === "test"
            ? {
                name: "test",
                schema: titlePropsSchema,
                pluginId: "test-plugin",
                renderers: { web: TestComponent },
              }
            : undefined,
        siteConfig: { title: "Test Site", description: "Test" },
        getContent: async (_route, section) => section.content ?? null,
        layouts: { default: TestLayout },
        getSiteLayoutInfo: async () => ({
          title: "Test Site",
          description: "Test",
          navigation: { primary: [], secondary: [] },
          copyright: "©",
        }),
      },
      () => {},
    );

    const home = await fs.readFile(join(outputDir, "index.html"), "utf-8");
    expect(home).toContain(
      '<link rel="canonical" href="https://site.example/">',
    );
    expect(home).toContain(
      '<meta property="og:url" content="https://site.example/">',
    );
    const about = await fs.readFile(
      join(outputDir, "about/index.html"),
      "utf-8",
    );
    expect(about).toContain(
      '<link rel="canonical" href="https://site.example/about">',
    );
    expect(about).toContain(
      '<meta property="og:url" content="https://site.example/about">',
    );
  });

  it("should fall back to site layout metadata when route metadata is omitted", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });

    const viewRegistry = {
      getViewTemplate: (_name: string): SiteViewTemplate => ({
        name: "test",
        schema: z.object({ content: z.string() }),
        pluginId: "test-plugin",
        renderers: {
          web: (props: Record<string, unknown>): ReactElement => {
            const { content } = contentPropsSchema.parse(props);
            return h("div", {}, content);
          },
        },
      }),
      registerRoute: (): void => {},
      getRoute: (): undefined => undefined,
      listRoutes: (): RouteDefinition[] => [],
      registerViewTemplate: (): void => {},
      listViewTemplates: (): SiteViewTemplate[] => [],
      validateViewTemplate: (): boolean => true,
      getRenderer: (): undefined => undefined,
      hasRenderer: (): boolean => false,
      listFormats: (): string[] => [],
    };

    const buildContext: BuildContext = {
      routes: [
        {
          id: "test",
          path: "/",
          title: "",
          description: "",
          layout: "default",
          sections: [
            {
              id: "content",
              template: "test",
              content: { content: "Hello World" },
            },
          ],
        },
      ],
      getViewTemplate: (name: string) => viewRegistry.getViewTemplate(name),
      siteConfig: {
        title: "Test Site",
        description: "Test Site Description",
      },
      getContent: async (_route, section) => section.content ?? null,
      layouts: { default: TestLayout },
      getSiteLayoutInfo: async () => ({
        title: "Test Site",
        description: "Test Site Description",
        navigation: {
          primary: [],
          secondary: [],
        },
        copyright: "© 2025 Test Site. All rights reserved.",
      }),
    };

    await builder.build(buildContext, () => {});

    const html = await fs.readFile(join(outputDir, "index.html"), "utf-8");
    expect(html).toContain("<title>Test Site</title>");
    expect(html).toContain(
      '<meta name="description" content="Test Site Description">',
    );
  });

  it("previews a page with no image of its own with the site's image", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });

    const viewRegistry = {
      getViewTemplate: (_name: string): SiteViewTemplate => ({
        name: "test",
        schema: z.object({ content: z.string() }),
        pluginId: "test-plugin",
        renderers: {
          web: (props: Record<string, unknown>): ReactElement => {
            const { content } = contentPropsSchema.parse(props);
            return h("div", {}, content);
          },
        },
      }),
      registerRoute: (): void => {},
      getRoute: (): undefined => undefined,
      listRoutes: (): RouteDefinition[] => [],
      registerViewTemplate: (): void => {},
      listViewTemplates: (): SiteViewTemplate[] => [],
      validateViewTemplate: (): boolean => true,
      getRenderer: (): undefined => undefined,
      hasRenderer: (): boolean => false,
      listFormats: (): string[] => [],
    };

    const buildContext: BuildContext = {
      routes: [
        {
          id: "test",
          path: "/",
          title: "",
          description: "",
          layout: "default",
          sections: [
            {
              id: "content",
              template: "test",
              content: { content: "Hello World" },
            },
          ],
        },
      ],
      getViewTemplate: (name: string) => viewRegistry.getViewTemplate(name),
      siteConfig: {
        title: "Test Site",
        description: "Test Site Description",
      },
      siteUrl: "https://test.site",
      images: {
        "site-card": {
          src: "/images/site-card.webp",
          original: "/images/site-card.jpg",
          width: 1200,
          height: 630,
        },
      },
      getContent: async (_route, section) => section.content ?? null,
      layouts: { default: TestLayout },
      getSiteLayoutInfo: async () => ({
        title: "Test Site",
        description: "Test Site Description",
        navigation: {
          primary: [],
          secondary: [],
        },
        copyright: "© 2025 Test Site. All rights reserved.",
        ogImageId: "site-card",
      }),
    };

    await builder.build(buildContext, () => {});

    const html = await fs.readFile(join(outputDir, "index.html"), "utf-8");
    expect(html).toContain(
      '<meta property="og:image" content="https://test.site/images/site-card.jpg">',
    );
    expect(html).toContain(
      '<meta name="twitter:image" content="https://test.site/images/site-card.jpg">',
    );
  });

  it("should create nested directories for routes", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });

    const viewRegistry = {
      getViewTemplate: (_name: string): SiteViewTemplate => ({
        name: "test",
        schema: z.object({ content: z.string() }),
        pluginId: "test-plugin",
        renderers: {
          web: (props: Record<string, unknown>): ReactElement => {
            const { content } = contentPropsSchema.parse(props);
            return h("div", {}, content);
          },
        },
      }),
      registerRoute: (): void => {},
      getRoute: (): undefined => undefined,
      listRoutes: (): RouteDefinition[] => [],
      registerViewTemplate: (): void => {},
      listViewTemplates: (): SiteViewTemplate[] => [],
      validateViewTemplate: (): boolean => true,
      getRenderer: (): undefined => undefined,
      hasRenderer: (): boolean => false,
      listFormats: (): string[] => [],
    };

    const buildContext: BuildContext = {
      routes: [
        {
          id: "team",
          path: "/about/team",
          title: "Team Page",
          description: "About our team",
          layout: "default",
          sections: [
            {
              id: "content",
              template: "test",
              content: { content: "Team content" },
            },
          ],
        },
      ],
      getViewTemplate: (name: string) => viewRegistry.getViewTemplate(name),
      siteConfig: {
        title: "Test Site",
        description: "Test",
      },
      getContent: async (_route, section) => section.content ?? null,
      layouts: { default: TestLayout },
      getSiteLayoutInfo: async () => ({
        title: "Test Site",
        description: "Test Site Description",
        navigation: {
          primary: [],
          secondary: [],
        },
        copyright: "© 2025 Test Site. All rights reserved.",
      }),
    };

    await builder.build(buildContext, () => {});

    const teamPath = join(outputDir, "about/team/index.html");
    const exists = await fs
      .access(teamPath)
      .then(() => true)
      .catch(() => false);
    expect(exists).toBe(true);
  });

  it("writes the site's /404 page as 404.html, the page the server answers unknown paths with", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });

    const viewRegistry = {
      getViewTemplate: (_name: string): SiteViewTemplate => ({
        name: "test",
        schema: z.object({ content: z.string() }),
        pluginId: "test-plugin",
        renderers: {
          web: (props: Record<string, unknown>): ReactElement => {
            const { content } = contentPropsSchema.parse(props);
            return h("div", {}, content);
          },
        },
      }),
      registerRoute: (): void => {},
      getRoute: (): undefined => undefined,
      listRoutes: (): RouteDefinition[] => [],
      registerViewTemplate: (): void => {},
      listViewTemplates: (): SiteViewTemplate[] => [],
      validateViewTemplate: (): boolean => true,
      getRenderer: (): undefined => undefined,
      hasRenderer: (): boolean => false,
      listFormats: (): string[] => [],
    };

    const buildContext: BuildContext = {
      routes: [
        {
          id: "not-found",
          path: "/404",
          title: "Team Page",
          description: "About our team",
          layout: "default",
          sections: [
            {
              id: "content",
              template: "test",
              content: { content: "Team content" },
            },
          ],
        },
      ],
      getViewTemplate: (name: string) => viewRegistry.getViewTemplate(name),
      siteConfig: {
        title: "Test Site",
        description: "Test",
      },
      getContent: async (_route, section) => section.content ?? null,
      layouts: { default: TestLayout },
      getSiteLayoutInfo: async () => ({
        title: "Test Site",
        description: "Test Site Description",
        navigation: {
          primary: [],
          secondary: [],
        },
        copyright: "© 2025 Test Site. All rights reserved.",
      }),
    };

    await builder.build(buildContext, () => {});

    expect(await fs.readFile(join(outputDir, "404.html"), "utf8")).toContain(
      "Team content",
    );
    const directory = await fs
      .access(join(outputDir, "404"))
      .then(() => true)
      .catch(() => false);
    expect(directory).toBe(false);
  });

  it("should handle missing templates gracefully", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });

    const viewRegistry = {
      getViewTemplate: (_name: string): undefined => undefined, // No templates found
      registerRoute: (): void => {},
      getRoute: (): undefined => undefined,
      listRoutes: (): RouteDefinition[] => [],
      registerViewTemplate: (): void => {},
      listViewTemplates: (): SiteViewTemplate[] => [],
      validateViewTemplate: (): boolean => true,
      getRenderer: (): undefined => undefined,
      hasRenderer: (): boolean => false,
      listFormats: (): string[] => [],
    };

    const buildContext: BuildContext = {
      routes: [
        {
          id: "test-missing",
          path: "/",
          title: "Test",
          description: "Test",
          layout: "default",
          sections: [
            {
              id: "missing",
              template: "non-existent",
              content: { data: "test" },
            },
          ],
        },
      ],
      getViewTemplate: (name: string) => viewRegistry.getViewTemplate(name),
      siteConfig: {
        title: "Test Site",
        description: "Test",
      },
      getContent: async (_route, section) => section.content ?? null,
      layouts: { default: TestLayout },
      getSiteLayoutInfo: async () => ({
        title: "Test Site",
        description: "Test Site Description",
        navigation: {
          primary: [],
          secondary: [],
        },
        copyright: "© 2025 Test Site. All rights reserved.",
      }),
    };

    // Should not throw
    await builder.build(buildContext, () => {});

    // Should still create the HTML file with empty content
    const html = await fs.readFile(join(outputDir, "index.html"), "utf-8");
    expect(html).toContain("<!DOCTYPE html>");
  });

  it("should fetch content from entities when not provided", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });

    const mockContent = { title: "Entity Content" };
    let contentFetched = false;

    const viewRegistry = {
      getViewTemplate: (_name: string): SiteViewTemplate => ({
        name: "test",
        schema: z.object({ title: z.string() }),
        pluginId: "test-plugin",
        renderers: {
          web: (props: Record<string, unknown>): ReactElement => {
            const { title } = titlePropsSchema.parse(props);
            return h("div", {}, title);
          },
        },
      }),
      registerRoute: (): void => {},
      getRoute: (): undefined => undefined,
      listRoutes: (): RouteDefinition[] => [],
      registerViewTemplate: (): void => {},
      listViewTemplates: (): SiteViewTemplate[] => [],
      validateViewTemplate: (): boolean => true,
      getRenderer: (): undefined => undefined,
      hasRenderer: (): boolean => false,
      listFormats: (): string[] => [],
    };

    const buildContext: BuildContext = {
      routes: [
        {
          id: "test-entity",
          path: "/",
          title: "Test",
          description: "Test",
          layout: "default",
          sections: [
            {
              id: "test",
              template: "test",
              dataQuery: {
                entityType: "site-content-preview",
                template: "test",
                query: { routeId: "landing", sectionId: "test" },
              },
            },
          ],
        },
      ],
      getViewTemplate: (name: string) => viewRegistry.getViewTemplate(name),
      siteConfig: {
        title: "Test Site",
        description: "Test",
      },
      getContent: async (_route, section) => {
        contentFetched = true;
        expect(section.dataQuery).toBeDefined();
        return mockContent;
      },
      layouts: { default: TestLayout },
      getSiteLayoutInfo: async () => ({
        title: "Test Site",
        description: "Test",
        navigation: {
          primary: [],
          secondary: [],
        },
        copyright: "© 2025 Test Site. All rights reserved.",
      }),
    };

    await builder.build(buildContext, () => {});

    expect(contentFetched).toBe(true);

    const html = await fs.readFile(join(outputDir, "index.html"), "utf-8");
    expect(html).toContain("Entity Content");
  });

  it("should inject route title and pageLabel into section content", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });

    const injectedPropsSchema = z.object({
      pageTitle: z.string().nullable().default(null),
      pageLabel: z.string().nullable().default(null),
    });

    const viewRegistry = {
      getViewTemplate: (_name: string): SiteViewTemplate => ({
        name: "list",
        schema: injectedPropsSchema,
        pluginId: "test-plugin",
        renderers: {
          web: (props: Record<string, unknown>): ReactElement => {
            const { pageTitle, pageLabel } = injectedPropsSchema.parse(props);
            return h(
              "div",
              {},
              `title=${pageTitle ?? ""}|label=${pageLabel ?? ""}`,
            );
          },
        },
      }),
      registerRoute: (): void => {},
      getRoute: (): undefined => undefined,
      listRoutes: (): RouteDefinition[] => [],
      registerViewTemplate: (): void => {},
      listViewTemplates: (): SiteViewTemplate[] => [],
      validateViewTemplate: (): boolean => true,
      getRenderer: (): undefined => undefined,
      hasRenderer: (): boolean => false,
      listFormats: (): string[] => [],
    };

    const buildContext: BuildContext = {
      routes: [
        {
          id: "post-index-page-2",
          path: "/posts/page/2",
          title: "Posts - Page 2",
          pageLabel: "Posts",
          description: "Browse all posts - Page 2",
          layout: "default",
          sections: [
            {
              id: "list",
              template: "list",
              content: {},
            },
          ],
        },
      ],
      getViewTemplate: (name: string) => viewRegistry.getViewTemplate(name),
      siteConfig: {
        title: "Test Site",
        description: "Test Site Description",
      },
      getContent: async (_route, section) => section.content ?? null,
      layouts: { default: TestLayout },
      getSiteLayoutInfo: async () => ({
        title: "Test Site",
        description: "Test Site Description",
        navigation: {
          primary: [],
          secondary: [],
        },
        copyright: "© 2025 Test Site. All rights reserved.",
      }),
    };

    await builder.build(buildContext, () => {});

    const html = await fs.readFile(
      join(outputDir, "posts/page/2/index.html"),
      "utf-8",
    );
    expect(html).toContain("title=Posts - Page 2|label=Posts");
  });

  it("should clean up directories but preserve images/", async () => {
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: new MockCSSProcessor(),
    });

    // Create test files in output and working dirs
    await fs.mkdir(outputDir, { recursive: true });
    await fs.writeFile(join(outputDir, "test.txt"), "test");
    await fs.mkdir(join(outputDir, "images"), { recursive: true });
    await fs.writeFile(join(outputDir, "images/photo.webp"), "fake");
    await fs.mkdir(workingDir, { recursive: true });
    await fs.writeFile(join(workingDir, "test.txt"), "test");

    await builder.clean();

    // Working directory should be fully removed
    const workingExists = await fs
      .access(workingDir)
      .then(() => true)
      .catch(() => false);
    expect(workingExists).toBe(false);

    // Output files should be removed, but images/ preserved
    const testFileExists = await fs
      .access(join(outputDir, "test.txt"))
      .then(() => true)
      .catch(() => false);
    expect(testFileExists).toBe(false);

    const imagesExists = await fs
      .access(join(outputDir, "images/photo.webp"))
      .then(() => true)
      .catch(() => false);
    expect(imagesExists).toBe(true);
  });

  // NOTE: Tests for extracting data URLs and entity://image references from
  // rendered HTML were removed. Image resolution now happens BEFORE rendering
  // via ImageBuildService + ImageRendererProvider (Astro-like approach).
  // See shared/site-engine/test/image-build-service.test.ts for image resolution tests.

  /* removed: "should NOT inline data URLs" — covered by image-build-service tests */
  /* removed: "should extract entity://image from markdown" — covered by image-build-service tests */

  describe("UI Slots", () => {
    it("should pass slots to layout component", async () => {
      const builder = createReactBuilder({
        logger,
        outputDir,
        workingDir,
        cssProcessor: new MockCSSProcessor(),
      });

      // Create a slot registry with a registered render function
      const slotRegistry = new UISlotRegistry();

      slotRegistry.register("footer-top", {
        pluginId: "newsletter",
        render: () =>
          h(
            "div",
            { className: "newsletter", key: "newsletter" },
            "Subscribe to newsletter",
          ),
      });

      // Track if slots were passed to layout
      let receivedSlots: LayoutSlots | undefined;
      const LayoutWithSlots: LayoutComponent = ({ sections, slots }) => {
        receivedSlots = slots;
        return h("main", {}, [
          ...sections,
          // Render slot components if present
          slots?.hasSlot("footer-top")
            ? h(
                "footer",
                { key: "footer" },
                slots.getSlot("footer-top").map((entry) => entry.render()),
              )
            : null,
        ]);
      };

      const viewRegistry = {
        getViewTemplate: (_name: string): SiteViewTemplate => ({
          name: "test",
          schema: z.object({ title: z.string() }),
          pluginId: "test-plugin",
          renderers: {
            web: (props: Record<string, unknown>): ReactElement => {
              const { title } = titlePropsSchema.parse(props);
              return h("div", {}, title);
            },
          },
        }),
        registerRoute: (): void => {},
        getRoute: (): undefined => undefined,
        listRoutes: (): RouteDefinition[] => [],
        registerViewTemplate: (): void => {},
        listViewTemplates: (): SiteViewTemplate[] => [],
        validateViewTemplate: (): boolean => true,
        getRenderer: (): undefined => undefined,
        hasRenderer: (): boolean => false,
        listFormats: (): string[] => [],
      };

      const buildContext: BuildContext = {
        routes: [
          {
            id: "test",
            path: "/",
            title: "Test Page",
            description: "Test Description",
            layout: "default",
            sections: [
              {
                id: "test-section",
                template: "test",
                content: { title: "Hello World" },
              },
            ],
          },
        ],
        getViewTemplate: (name: string) => viewRegistry.getViewTemplate(name),
        siteConfig: {
          title: "Test Site",
          description: "Test Site Description",
        },
        getContent: async (_route, section) => section.content ?? null,
        layouts: { default: LayoutWithSlots },
        getSiteLayoutInfo: async () => ({
          title: "Test Site",
          description: "Test Site Description",
          navigation: { primary: [], secondary: [] },
          copyright: "© 2025 Test Site. All rights reserved.",
        }),
        slots: slotRegistry,
      };

      await builder.build(buildContext, () => {});

      // Verify slots were passed to layout
      expect(receivedSlots).toBeDefined();
      expect(receivedSlots?.hasSlot("footer-top")).toBe(true);

      // Verify slot component was rendered in HTML
      const html = await fs.readFile(join(outputDir, "index.html"), "utf-8");
      expect(html).toContain("Subscribe to newsletter");
      expect(html).toContain('class="newsletter"');
    });

    it("should render slots in priority order", async () => {
      const builder = createReactBuilder({
        logger,
        outputDir,
        workingDir,
        cssProcessor: new MockCSSProcessor(),
      });

      const slotRegistry = new UISlotRegistry();

      // Register render functions with different priorities
      slotRegistry.register("footer-top", {
        pluginId: "low-priority",
        render: (): ReactElement => h("span", { key: "low" }, "Low"),
        priority: 10,
      });
      slotRegistry.register("footer-top", {
        pluginId: "high-priority",
        render: (): ReactElement => h("span", { key: "high" }, "High"),
        priority: 100,
      });
      slotRegistry.register("footer-top", {
        pluginId: "medium-priority",
        render: (): ReactElement => h("span", { key: "medium" }, "Medium"),
        priority: 50,
      });

      const LayoutWithSlots: LayoutComponent = ({ sections, slots }) => {
        return h("main", {}, [
          ...sections,
          h(
            "div",
            { id: "slot-container", key: "slot-container" },
            slots?.getSlot("footer-top").map((entry) => entry.render()),
          ),
        ]);
      };

      const viewRegistry = {
        getViewTemplate: (_name: string): SiteViewTemplate => ({
          name: "test",
          schema: z.object({}),
          pluginId: "test-plugin",
          renderers: { web: (): ReactElement => h("div", {}, "Content") },
        }),
        registerRoute: (): void => {},
        getRoute: (): undefined => undefined,
        listRoutes: (): RouteDefinition[] => [],
        registerViewTemplate: (): void => {},
        listViewTemplates: (): SiteViewTemplate[] => [],
        validateViewTemplate: (): boolean => true,
        getRenderer: (): undefined => undefined,
        hasRenderer: (): boolean => false,
        listFormats: (): string[] => [],
      };

      const buildContext: BuildContext = {
        routes: [
          {
            id: "test",
            path: "/",
            title: "Test",
            description: "Test",
            layout: "default",
            sections: [{ id: "content", template: "test", content: {} }],
          },
        ],
        getViewTemplate: (name: string) => viewRegistry.getViewTemplate(name),
        siteConfig: { title: "Test", description: "Test" },
        getContent: async (_route, section) => section.content ?? null,
        layouts: { default: LayoutWithSlots },
        getSiteLayoutInfo: async () => ({
          title: "Test",
          description: "Test",
          navigation: { primary: [], secondary: [] },
          copyright: "© 2025 Test",
        }),
        slots: slotRegistry,
      };

      await builder.build(buildContext, () => {});

      const html = await fs.readFile(join(outputDir, "index.html"), "utf-8");
      // Verify order: High should come before Medium, Medium before Low
      const highPos = html.indexOf("High");
      const mediumPos = html.indexOf("Medium");
      const lowPos = html.indexOf("Low");
      expect(highPos).toBeLessThan(mediumPos);
      expect(mediumPos).toBeLessThan(lowPos);
    });

    it("should handle empty slot registry gracefully", async () => {
      const builder = createReactBuilder({
        logger,
        outputDir,
        workingDir,
        cssProcessor: new MockCSSProcessor(),
      });

      const emptySlotRegistry = new UISlotRegistry();

      const LayoutWithSlots: LayoutComponent = ({ sections, slots }) => {
        return h("main", {}, [
          ...sections,
          // Should handle empty slots gracefully
          slots?.hasSlot("footer-top")
            ? h(
                "footer",
                { key: "footer" },
                slots.getSlot("footer-top").map((entry) => entry.render()),
              )
            : h(
                "footer",
                { id: "empty-footer", key: "footer" },
                "Default footer",
              ),
        ]);
      };

      const viewRegistry = {
        getViewTemplate: (_name: string): SiteViewTemplate => ({
          name: "test",
          schema: z.object({}),
          pluginId: "test-plugin",
          renderers: { web: (): ReactElement => h("div", {}, "Content") },
        }),
        registerRoute: (): void => {},
        getRoute: (): undefined => undefined,
        listRoutes: (): RouteDefinition[] => [],
        registerViewTemplate: (): void => {},
        listViewTemplates: (): SiteViewTemplate[] => [],
        validateViewTemplate: (): boolean => true,
        getRenderer: (): undefined => undefined,
        hasRenderer: (): boolean => false,
        listFormats: (): string[] => [],
      };

      const buildContext: BuildContext = {
        routes: [
          {
            id: "test",
            path: "/",
            title: "Test",
            description: "Test",
            layout: "default",
            sections: [{ id: "content", template: "test", content: {} }],
          },
        ],
        getViewTemplate: (name: string) => viewRegistry.getViewTemplate(name),
        siteConfig: { title: "Test", description: "Test" },
        getContent: async (_route, section) => section.content ?? null,
        layouts: { default: LayoutWithSlots },
        getSiteLayoutInfo: async () => ({
          title: "Test",
          description: "Test",
          navigation: { primary: [], secondary: [] },
          copyright: "© 2025 Test",
        }),
        slots: emptySlotRegistry,
      };

      await builder.build(buildContext, () => {});

      const html = await fs.readFile(join(outputDir, "index.html"), "utf-8");
      // Should render default footer since no slots registered
      expect(html).toContain('id="empty-footer"');
      expect(html).toContain("Default footer");
    });

    it("should work without slots (backwards compatibility)", async () => {
      const builder = createReactBuilder({
        logger,
        outputDir,
        workingDir,
        cssProcessor: new MockCSSProcessor(),
      });

      // Layout that handles missing slots prop
      const LayoutWithOptionalSlots: LayoutComponent = ({
        sections,
        slots,
      }) => {
        return h("main", {}, [
          ...sections,
          slots?.hasSlot("footer-top")
            ? h("footer", { key: "footer" }, "Has slots")
            : h("footer", { key: "footer" }, "No slots"),
        ]);
      };

      const viewRegistry = {
        getViewTemplate: (_name: string): SiteViewTemplate => ({
          name: "test",
          schema: z.object({}),
          pluginId: "test-plugin",
          renderers: { web: (): ReactElement => h("div", {}, "Content") },
        }),
        registerRoute: (): void => {},
        getRoute: (): undefined => undefined,
        listRoutes: (): RouteDefinition[] => [],
        registerViewTemplate: (): void => {},
        listViewTemplates: (): SiteViewTemplate[] => [],
        validateViewTemplate: (): boolean => true,
        getRenderer: (): undefined => undefined,
        hasRenderer: (): boolean => false,
        listFormats: (): string[] => [],
      };

      // BuildContext without slots property
      const buildContext: BuildContext = {
        routes: [
          {
            id: "test",
            path: "/",
            title: "Test",
            description: "Test",
            layout: "default",
            sections: [{ id: "content", template: "test", content: {} }],
          },
        ],
        getViewTemplate: (name: string) => viewRegistry.getViewTemplate(name),
        siteConfig: { title: "Test", description: "Test" },
        getContent: async (_route, section) => section.content ?? null,
        layouts: { default: LayoutWithOptionalSlots },
        getSiteLayoutInfo: async () => ({
          title: "Test",
          description: "Test",
          navigation: { primary: [], secondary: [] },
          copyright: "© 2025 Test",
        }),
        // No slots property - testing backwards compatibility
      };

      await builder.build(buildContext, () => {});

      const html = await fs.readFile(join(outputDir, "index.html"), "utf-8");
      expect(html).toContain("No slots");
    });
  });

  it("gives Tailwind the classes of the pages it rendered, never the pages", async () => {
    const seen: Array<{ inputCSS: string; candidates: string }> = [];
    const builder = createReactBuilder({
      logger,
      outputDir,
      workingDir,
      cssProcessor: {
        process: async (
          inputCSS,
          outputPath,
          _workingDir,
          _outputDir,
          _logger,
          _signal,
          sources = [],
        ): Promise<void> => {
          seen.push({
            inputCSS,
            candidates: (
              await Promise.all(
                sources.map((source) => fs.readFile(source, "utf8")),
              )
            ).join("\n"),
          });
          await fs.writeFile(outputPath, "", "utf8");
        },
      },
    });
    const Page = (props: Record<string, unknown>): ReactElement => {
      const { title } = titlePropsSchema.parse(props);
      return h("p", { className: "reading-measure italic" }, title);
    };
    // HTML another part of the build placed in the output, such as a staged
    // artifact: Tailwind has always seen it, so it still does.
    await fs.mkdir(join(outputDir, "staged"), { recursive: true });
    await fs.writeFile(
      join(outputDir, "staged", "extra.html"),
      '<b class="staged-marker">x</b>',
    );

    await builder.build(
      {
        routes: [
          {
            id: "page",
            path: "/page",
            title: "Page",
            description: "Page",
            layout: "default",
            sections: [
              {
                id: "body",
                template: "page",
                content: { title: "Text" },
              },
            ],
          },
        ],
        getViewTemplate: (name: string): SiteViewTemplate | undefined =>
          name === "page"
            ? {
                name: "page",
                schema: titlePropsSchema,
                pluginId: "test-plugin",
                renderers: { web: Page },
              }
            : undefined,
        siteConfig: { title: "Site", description: "Site" },
        getContent: async (_route, section) => section.content ?? null,
        layouts: { default: TestLayout },
        getSiteLayoutInfo: async () => ({
          title: "Site",
          description: "Site",
          navigation: { primary: [], secondary: [] },
          copyright: "",
        }),
      },
      () => {},
    );

    const [styles] = seen;
    if (!styles) throw new Error("Expected the stylesheet to be built");
    expect(styles.inputCSS).not.toContain('@source "./**/*.html"');
    const candidates = styles.candidates.split("\n");
    expect(candidates).toContain("reading-measure");
    expect(candidates).toContain("italic");
    expect(candidates).toContain("staged-marker");
  });
});
