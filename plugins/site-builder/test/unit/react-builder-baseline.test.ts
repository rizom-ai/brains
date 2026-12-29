import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { promises as fs } from "fs";
import { tmpdir } from "os";
import { join, relative } from "path";
import { createSilentLogger, normalizeRendererHtml } from "@brains/test-utils";
import { MarkdownContent } from "@rizom/brain-ui";
import { Head } from "@rizom/brain-ui/internal";
import type { LayoutComponent } from "@brains/site-engine";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import { Fragment, createElement as h, type ReactElement } from "react";
import { createReactBuilder } from "../../src/lib/react-builder";
import type { SiteViewTemplate } from "../../src/lib/site-view-template";
import { MockCSSProcessor } from "../mocks/mock-css-processor";
import { createRendererTestContext } from "../test-helpers";

const pageSchema = z.object({
  heading: z.string(),
  pageTitle: z.string(),
  pageLabel: z.string().nullable().default(null),
});

const fullscreenSchema = z.object({ message: z.string() });
const proseSchema = z.object({ markdown: z.string() });

async function listFiles(root: string, directory = root): Promise<string[]> {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry): Promise<string[]> => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return listFiles(root, path);
      return [relative(root, path)];
    }),
  );
  return files.flat().sort();
}

async function readOutputSnapshot(
  root: string,
): Promise<Record<string, string>> {
  const files = await listFiles(root);
  return Object.fromEntries(
    await Promise.all(
      files.map(async (file) => [
        file,
        (await fs.readFile(join(root, file))).toString("base64"),
      ]),
    ),
  );
}

/** Records whether the build's scripts exist when styles are compiled. */
class ScriptAwareCSSProcessor extends MockCSSProcessor {
  public scriptOnDisk = false;

  override async process(
    ...args: Parameters<MockCSSProcessor["process"]>
  ): Promise<void> {
    const outputDir = args[3];
    this.scriptOnDisk = await fs
      .access(join(outputDir, "scripts", "page.js"))
      .then(
        () => true,
        () => false,
      );
    return super.process(...args);
  }
}

function count(text: string, value: string): number {
  return text.split(value).length - 1;
}

describe("ReactBuilder behavioral baseline", () => {
  let testDir: string;
  let outputDir: string;
  let workingDir: string;

  beforeEach(async () => {
    testDir = await fs.mkdtemp(join(tmpdir(), "react-builder-baseline-"));
    outputDir = join(testDir, "output");
    workingDir = join(testDir, "working");
  });

  afterEach(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it("characterizes representative routes, metadata, scripts, assets, theme CSS, and progress", async () => {
    const layout: LayoutComponent = ({ sections, title, path, siteInfo }) =>
      h(
        "div",
        { "data-layout": "default", "data-path": path },
        h("header", {}, `${siteInfo.title} | ${title}`),
        h(
          "nav",
          {},
          siteInfo.navigation.primary.map((item) =>
            h("a", { href: item.href, key: item.href }, item.label),
          ),
        ),
        h("main", {}, sections),
      );

    const pageComponent = (props: Record<string, unknown>): ReactElement => {
      const { heading, pageTitle, pageLabel } = pageSchema.parse(props);
      return h(
        "section",
        {},
        h("h1", {}, heading),
        h("p", { "data-page-title": pageTitle }, pageLabel ?? "no-label"),
      );
    };

    const authoredHeadComponent = (
      props: Record<string, unknown>,
    ): ReactElement => {
      const { heading, pageTitle, pageLabel } = pageSchema.parse(props);
      return h(
        Fragment,
        {},
        h(Head, {
          title: "Authored Head",
          description: "Authored description",
          canonicalUrl: "/canonical-writing",
        }),
        h(
          "article",
          { "data-section": "article" },
          h("h1", {}, heading),
          h("p", {}, `${pageTitle} | ${pageLabel ?? "no-label"}`),
        ),
      );
    };

    const templates: Record<string, SiteViewTemplate> = {
      "baseline:page": {
        name: "baseline:page",
        schema: pageSchema,
        pluginId: "baseline",
        renderers: { web: pageComponent },
        runtimeScripts: [{ src: "/scripts/page.js", defer: true }],
        staticAssets: {
          "/scripts/page.js": "console.log('template asset');",
        },
      },
      "baseline:article": {
        name: "baseline:article",
        schema: pageSchema,
        pluginId: "baseline",
        renderers: { web: authoredHeadComponent },
      },
      "baseline:fullscreen": {
        name: "baseline:fullscreen",
        schema: fullscreenSchema,
        pluginId: "baseline",
        renderers: {
          web: (props: Record<string, unknown>): ReactElement => {
            const { message } = fullscreenSchema.parse(props);
            return h("div", {}, message);
          },
        },
        fullscreen: true,
      },
      "baseline:prose": {
        name: "baseline:prose",
        schema: proseSchema,
        pluginId: "baseline",
        renderers: {
          web: (props: Record<string, unknown>): ReactElement => {
            const { markdown } = proseSchema.parse(props);
            return h("article", {}, h(MarkdownContent, { markdown }));
          },
        },
      },
    };

    const context = createRendererTestContext({
      routes: [
        {
          id: "home",
          path: "/",
          title: "Home Route",
          description: "Home description",
          layout: "default",
          sections: [
            {
              id: "hero",
              template: "baseline:page",
              content: { heading: "Home heading" },
            },
          ],
        },
        {
          id: "writing",
          path: "/writing",
          title: "Writing Route",
          pageLabel: "Essays",
          description: "Writing description",
          layout: "default",
          sections: [
            {
              id: "article",
              template: "baseline:article",
              content: { heading: "Writing heading" },
            },
          ],
        },
        {
          id: "posts",
          path: "/posts",
          title: "Entity List Route",
          description: "Entity list description",
          layout: "default",
          sections: [
            {
              id: "list",
              template: "baseline:page",
              content: { heading: "Entity list" },
            },
          ],
        },
        {
          id: "post-detail",
          path: "/posts/example",
          title: "Entity Detail Route",
          description: "Entity detail description",
          layout: "default",
          sections: [
            {
              id: "detail",
              template: "baseline:page",
              content: { heading: "Entity detail" },
            },
          ],
        },
        {
          id: "prose",
          path: "/prose",
          title: "Markdown Route",
          description: "Markdown description",
          layout: "default",
          sections: [
            {
              id: "prose",
              template: "baseline:prose",
              content: {
                markdown:
                  "## Renderer prose\n\nA quote with `code`, > and an apostrophe.",
              },
            },
          ],
        },
        {
          id: "canvas",
          path: "/canvas",
          title: "Canvas Route",
          description: "Canvas description",
          layout: "default",
          sections: [
            {
              id: "canvas",
              template: "baseline:fullscreen",
              content: { message: "Fullscreen output" },
            },
          ],
        },
      ],
      siteConfig: {
        title: "Baseline Site",
        description: "Baseline description",
        themeMode: "light",
        analyticsScript: '<script id="analytics"></script>',
      },
      getViewTemplate: (name) => templates[name],
      layouts: { default: layout },
      siteLayoutInfo: {
        title: "Baseline Site",
        description: "Baseline description",
        copyright: "Baseline copyright",
        navigation: {
          primary: [{ label: "Writing", href: "/writing", priority: 10 }],
          secondary: [],
        },
      },
      themeCSS: ":root { --color-brand: #123456; }",
      headScripts: ['<script id="global-head"></script>'],
      staticAssets: {
        "/scripts/page.js": "console.log('site package override');",
        "/assets/site.txt": "site asset",
      },
      publicAssets: {
        "public/fixture.bin": Buffer.from([0, 1, 2, 3]).toString("base64"),
      },
    });

    const progress: string[] = [];
    const cssProcessor = new ScriptAwareCSSProcessor();
    const builder = createReactBuilder({
      logger: createSilentLogger(),
      outputDir,
      workingDir,
      cssProcessor,
    });

    await builder.build(
      context,
      (notification) => {
        if (notification.message) progress.push(notification.message);
      },
      new AbortController().signal,
    );

    const home = await fs.readFile(join(outputDir, "index.html"), "utf-8");
    const writing = await fs.readFile(
      join(outputDir, "writing", "index.html"),
      "utf-8",
    );
    const list = await fs.readFile(
      join(outputDir, "posts", "index.html"),
      "utf-8",
    );
    const detail = await fs.readFile(
      join(outputDir, "posts", "example", "index.html"),
      "utf-8",
    );
    const prose = await fs.readFile(
      join(outputDir, "prose", "index.html"),
      "utf-8",
    );
    const canvas = await fs.readFile(
      join(outputDir, "canvas", "index.html"),
      "utf-8",
    );
    const css = await fs.readFile(
      join(outputDir, "styles", "main.css"),
      "utf-8",
    );

    const firstOutputSnapshot = await readOutputSnapshot(outputDir);
    // Utilities toggled by runtime scripts are only found if the scripts are
    // on disk when Tailwind scans the output.
    expect(cssProcessor.scriptOnDisk).toBe(true);

    // Verify each route against the emitted bytes, not a fixed revision of base CSS.
    const stylesheet = `/styles/main.css?v=${sha256Hex(css).slice(0, 12)}`;
    for (const html of [home, writing, list, detail, prose, canvas]) {
      expect(html).toContain(`href="${stylesheet}"`);
      expect(
        normalizeRendererHtml(html.replace(stylesheet, "/styles/main.css"), {
          ignoreImagePreloads: true,
        }),
      ).toMatchSnapshot();
    }

    expect({
      files: Object.keys(firstOutputSnapshot),
      home: {
        title: home.includes("<title>Home Route</title>"),
        description: home.includes(
          '<meta name="description" content="Home description">',
        ),
        lightTheme: home.includes('data-theme="light"'),
        layout: home.includes('<div data-layout="default" data-path="/">'),
        navigation: home.includes('<a href="/writing">Writing</a>'),
        section: home.includes("Home heading"),
        injectedPageTitle: home.includes(
          '<p data-page-title="Home Route">no-label</p>',
        ),
        analytics: home.includes('<script id="analytics"></script>'),
        globalHead: home.includes('<script id="global-head"></script>'),
        routeScriptCount: count(home, 'src="/scripts/page.js?v='),
      },
      writing: {
        authoredTitle: writing.includes("<title>Authored Head</title>"),
        authoredDescription: writing.includes(
          '<meta name="description" content="Authored description">',
        ),
        canonical: writing.includes(
          '<link rel="canonical" href="/canonical-writing">',
        ),
        injectedPageData: writing.includes("Writing Route | Essays"),
        routeScriptCount: count(writing, 'src="/scripts/page.js?v='),
      },
      canvas: {
        fullscreenContent: canvas.includes("<div>Fullscreen output</div>"),
        layoutApplied: canvas.includes('data-layout="default"'),
      },
      assets: {
        routeAsset: await fs.readFile(
          join(outputDir, "scripts", "page.js"),
          "utf-8",
        ),
        siteAsset: await fs.readFile(
          join(outputDir, "assets", "site.txt"),
          "utf-8",
        ),
        publicAsset: [
          ...(await fs.readFile(join(outputDir, "public", "fixture.bin"))),
        ],
      },
      css: {
        theme: css.includes(":root { --color-brand: #123456; }"),
        generatedUtility: css.includes(".text-theme { color: #1a202c; }"),
      },
      progress: {
        lifecycle: progress.filter((message) =>
          [
            "Starting React build",
            "Copying static assets",
            "Processing Tailwind CSS",
            "React build complete",
          ].includes(message),
        ),
        routes: progress
          .filter((message) => message.startsWith("Building route:"))
          .sort(),
      },
    }).toEqual({
      files: [
        "assets/site.txt",
        "canvas/index.html",
        "index.html",
        "posts/example/index.html",
        "posts/index.html",
        "prose/index.html",
        "public/fixture.bin",
        "scripts/page.js",
        "styles/main.css",
        "writing/index.html",
      ],
      home: {
        title: true,
        description: true,
        lightTheme: true,
        layout: true,
        navigation: true,
        section: true,
        injectedPageTitle: true,
        analytics: true,
        globalHead: true,
        routeScriptCount: 1,
      },
      writing: {
        authoredTitle: true,
        authoredDescription: true,
        canonical: true,
        injectedPageData: true,
        routeScriptCount: 0,
      },
      canvas: {
        fullscreenContent: true,
        layoutApplied: false,
      },
      assets: {
        routeAsset: "console.log('site package override');",
        siteAsset: "site asset",
        publicAsset: [0, 1, 2, 3],
      },
      css: {
        theme: true,
        generatedUtility: true,
      },
      progress: {
        lifecycle: [
          "Starting React build",
          "Copying static assets",
          "Processing Tailwind CSS",
          "React build complete",
        ],
        routes: [
          "Building route: /",
          "Building route: /canvas",
          "Building route: /posts",
          "Building route: /posts/example",
          "Building route: /prose",
          "Building route: /writing",
        ],
      },
    });

    const repeatedOutputDir = join(testDir, "repeated-output");
    const repeatedBuilder = createReactBuilder({
      logger: createSilentLogger(),
      outputDir: repeatedOutputDir,
      workingDir: join(testDir, "repeated-working"),
      cssProcessor: new MockCSSProcessor(),
    });
    await repeatedBuilder.build(
      context,
      () => {},
      new AbortController().signal,
    );

    expect(await readOutputSnapshot(repeatedOutputDir)).toEqual(
      firstOutputSnapshot,
    );
  });
});
