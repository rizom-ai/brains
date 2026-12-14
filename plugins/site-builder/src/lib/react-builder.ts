/// <reference types="../types.d.ts" />
import type {
  StaticSiteBuilder,
  StaticSiteBuilderOptions,
  BuildContext,
} from "./static-site-builder";
import { sha256Hex } from "@brains/utils/hash";
import { escapeHtml } from "@brains/utils/string-utils";
import {
  PageLanguageContext,
  type SiteLayoutInfo,
  type SiteMetadataTranslation,
} from "@brains/site-composition";
import type { Logger } from "@brains/utils/logger";
import type { ProgressNotification } from "@brains/utils/progress";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement as h } from "react";
import {
  HeadProvider,
  ImageRendererProvider,
  WikiLinkResolverProvider,
  type HeadProps,
} from "@rizom/brain-ui/internal";
import type { ReactNode } from "react";
import { dirname, join } from "path";
import { promises as fs } from "fs";
import {
  createHTMLShell,
  iconHeadPaths,
  routeOutputFile,
  createSiteImageRenderer,
  createSiteLinkResolver,
  HeadCollector,
  TailwindCandidates,
  TailwindCSSProcessor,
  type CSSProcessor,
  type PreparedRoute,
  type PreparedSiteEnvelope,
} from "@brains/site-engine";
// Import base CSS as text so it's inlined in the bundle (avoids __dirname issues)
import { baseCSS } from "../styles/base";
import { resolveSafeOutputFile } from "./output-path";
import { extractFontImports } from "./font-imports";

/**
 * React-based static site builder
 */
export class ReactBuilder implements StaticSiteBuilder {
  private logger: Logger;
  private workingDir: string;
  private outputDir: string;
  private cssProcessor: CSSProcessor;

  constructor(options: StaticSiteBuilderOptions) {
    this.logger = options.logger;
    this.workingDir = options.workingDir;
    this.outputDir = options.outputDir;
    this.cssProcessor = options.cssProcessor ?? new TailwindCSSProcessor();
  }

  async build(
    context: BuildContext,
    onProgress: (notification: ProgressNotification) => void,
    signal: AbortSignal,
  ): Promise<void> {
    signal.throwIfAborted();
    const { preparedBuild } = context;
    const total = context.routes.count + 4;
    let progress = 0;
    const reportProgress = (message: string): void => {
      progress++;
      onProgress({ message, progress, total });
    };

    reportProgress("Starting React build");

    // Create output directory
    await fs.mkdir(this.outputDir, { recursive: true });
    await fs.mkdir(join(this.outputDir, "styles"), { recursive: true });
    signal.throwIfAborted();

    // Build each page as its source prepares it, a few at a time, collecting
    // the classes each page uses for styling as it is written; the page is
    // dropped once written.
    const candidates = new TailwindCandidates();
    const rendered = new Set<string>();
    await context.routes.each(async (route) => {
      reportProgress(`Building route: ${route.path}`);
      const page = await this.buildRoute(route, context, preparedBuild, signal);
      rendered.add(page.file);
      candidates.add(page.html);
    }, signal);

    // Write app public files captured during build preparation.
    reportProgress("Copying static assets");
    await this.writePublicAssets(preparedBuild.publicAssets, signal);
    // Files the build drew itself, such as an installable site's PNG icons.
    await this.writePublicAssets(preparedBuild.generatedAssets ?? {}, signal);

    // Write inline static assets: files declared by templates in use on the
    // built routes (e.g. the file behind a runtimeScripts src), merged with
    // assets supplied by the SitePackage (canvas scripts, fonts, etc.) —
    // keyed by output path, values are file contents as strings. On a path
    // collision the SitePackage wins.
    await this.writeInlineStaticAssets(preparedBuild.staticAssets, signal);
    signal.throwIfAborted();

    // Styles come last: Tailwind reads the classes the pages use and scans
    // the runtime scripts that toggle classes on them, so both must be done.
    reportProgress("Processing Tailwind CSS");
    const stylesheet = await this.processStyles(
      preparedBuild.themeCSS ?? "",
      candidates,
      rendered,
      signal,
    );
    signal.throwIfAborted();

    await versionPageAssets(
      rendered,
      preparedBuild.staticAssets,
      stylesheet,
      signal,
    );
    reportProgress("React build complete");
  }

  async clean(): Promise<void> {
    this.logger.debug("Cleaning build artifacts");

    // Remove working directory
    try {
      await fs.rm(this.workingDir, { recursive: true, force: true });
    } catch (error) {
      this.logger.warn(`Failed to clean working directory: ${error}`);
    }

    // Remove output directory contents, preserving generated image variants.
    try {
      const entries = await fs.readdir(this.outputDir, {
        withFileTypes: true,
      });
      for (const entry of entries) {
        if (entry.name === "images") continue;
        const fullPath = join(this.outputDir, entry.name);
        await fs.rm(fullPath, { recursive: true, force: true });
      }
    } catch {
      // Output directory may not exist — that's fine
    }
  }

  private async buildRoute(
    route: PreparedRoute,
    context: BuildContext,
    preparedBuild: PreparedSiteEnvelope,
    signal: AbortSignal,
  ): Promise<{ file: string; html: string }> {
    signal.throwIfAborted();
    this.logger.debug(`Building route: ${route.path}`);

    const sectionComponents = this.createSectionComponents(
      route.sections,
      context,
    );
    // A translated page wears the site's chrome in its language and lists
    // the pages of its language.
    const siteLayoutInfo = {
      ...translatedSite(preparedBuild.site, route.siteTranslation),
      ...(route.siteNavigation && { navigation: route.siteNavigation }),
    };
    const alternates = route.alternates ?? [];

    // Create head collector for SSR, linking only the icons the build has.
    const icon =
      preparedBuild.staticAssets["/favicon.svg"] ??
      preparedBuild.staticAssets["/favicon.png"];
    const headPaths = iconHeadPaths(
      [
        ...Object.keys(preparedBuild.staticAssets),
        ...Object.keys(preparedBuild.publicAssets),
      ],
      icon === undefined ? undefined : sha256Hex(icon).slice(0, 12),
    );
    const headCollector = new HeadCollector(
      preparedBuild.site.title,
      headPaths,
    );

    // Get image renderer for markdown content (if ImageBuildService is available)
    const imageRenderer = createSiteImageRenderer(preparedBuild.images);
    // Links to entries become links to their pages.
    const wikiLinkResolver = createSiteLinkResolver(preparedBuild.links ?? {});

    let layoutHtml: string;

    if (route.fullscreen) {
      // Fullscreen: render sections directly, no page layout shell
      const wrapper = h(HeadProvider, {
        headCollector,
        children: h(ImageRendererProvider, {
          imageRenderer,
          children: h(WikiLinkResolverProvider, {
            wikiLinkResolver,
            children: h("div", null, ...sectionComponents),
          }),
        }),
      });
      layoutHtml = renderToStaticMarkup(
        h(PageLanguageContext.Provider, { value: route.language }, wrapper),
      );
    } else {
      // Normal: wrap sections in the site layout
      const layoutName = route.layout;
      const LayoutComponent = context.layouts[layoutName];

      if (!LayoutComponent) {
        this.logger.error(`Layout not found: ${layoutName}`);
        throw new Error(`Layout not found: ${layoutName}`);
      }

      const resolvedTitle = route.title || siteLayoutInfo.title;
      const resolvedDescription =
        route.description || siteLayoutInfo.description;

      const layoutProps = {
        sections: sectionComponents,
        title: resolvedTitle,
        description: resolvedDescription,
        path: route.path,
        siteInfo: siteLayoutInfo,
        language: route.language,
        alternates,
        ...(context.slots && { slots: context.slots }),
        ...(route.layoutCopy !== undefined && { copy: route.layoutCopy }),
      };

      const layoutWithProvider = h(HeadProvider, {
        headCollector,
        children: h(ImageRendererProvider, {
          imageRenderer,
          children: h(WikiLinkResolverProvider, {
            wikiLinkResolver,
            children: h(LayoutComponent, layoutProps),
          }),
        }),
      });
      layoutHtml = renderToStaticMarkup(
        h(
          PageLanguageContext.Provider,
          { value: route.language },
          layoutWithProvider,
        ),
      );
    }
    signal.throwIfAborted();

    // Set default head props if no Head component was rendered
    if (!headCollector.getHeadProps()) {
      const headProps: HeadProps = {
        title: route.title || siteLayoutInfo.title,
        description: route.description || siteLayoutInfo.description,
      };

      headCollector.setHeadProps(headProps);
    }

    // A page with no image of its own previews with the site's; every page
    // names its own address in full, as its canonical and its og:url.
    const head = headCollector.getHeadProps();
    const siteImage = siteOgImage(preparedBuild);
    if (head) {
      headCollector.reset();
      headCollector.setHeadProps({
        ...head,
        ...(!head.ogImage && siteImage && { ogImage: siteImage }),
        canonicalUrl: absoluteUrl(
          head.canonicalUrl ?? route.path,
          preparedBuild.siteUrl,
        ),
      });
    }

    const allHeadScripts = [
      ...preparedBuild.globalHeadScripts,
      ...route.headScripts,
    ];

    // Create full HTML page with head data
    const html = createHTMLShell(
      layoutHtml,
      headCollector.generateHeadHTML() +
        languageLinks(alternates, preparedBuild.siteUrl),
      preparedBuild.site.title,
      preparedBuild.site.themeMode,
      preparedBuild.site.analyticsScript,
      allHeadScripts,
      headPaths,
      route.language,
    );

    // Determine output path
    const outputPath = routeOutputFile(route.path);
    const fullPath = resolveSafeOutputFile(this.outputDir, outputPath);

    // Ensure directory exists
    const dir = fullPath.substring(0, fullPath.lastIndexOf("/"));
    if (dir) {
      await fs.mkdir(dir, { recursive: true });
    }

    await fs.writeFile(fullPath, html, { encoding: "utf-8", signal });
    return { file: fullPath, html };
  }

  private createSectionComponents(
    sections: PreparedRoute["sections"],
    context: BuildContext,
  ): ReactNode[] {
    const sectionComponents: ReactNode[] = [];

    for (const section of sections) {
      const template = context.viewTemplates[section.template];
      const renderer = template?.renderers.web;
      if (!renderer || typeof renderer !== "function") {
        throw new Error(
          `Prepared template binding not found: ${section.template}`,
        );
      }

      sectionComponents.push(h(renderer, { ...section.data, key: section.id }));
      this.logger.debug(`Created component for section ${section.id}`);
    }

    return sectionComponents;
  }

  private async processStyles(
    themeCSS: string,
    candidates: TailwindCandidates,
    rendered: ReadonlySet<string>,
    signal: AbortSignal,
  ): Promise<string> {
    signal.throwIfAborted();
    this.logger.debug("Processing CSS styles");

    // HTML the build placed beside the pages, such as staged artifacts or
    // public files, is styled as before: its classes join the pages'.
    await collectOtherPages(this.outputDir, rendered, candidates, signal);
    const candidatesFile = join(this.workingDir, "tailwind-candidates.html");
    await fs.mkdir(this.workingDir, { recursive: true });
    await fs.writeFile(candidatesFile, candidates.toSource(), {
      encoding: "utf-8",
      signal,
    });
    // baseCSS is imported at the top of the file as text (inlined in bundle)
    // This avoids __dirname path issues when running from a bundled build

    // Extract font imports from base and theme CSS
    const { imports: baseImports, cssWithoutImports: baseCSSClean } =
      extractFontImports(baseCSS);
    const { imports: themeImports, cssWithoutImports: themeCSSClean } =
      extractFontImports(themeCSS);

    // Build CSS for Tailwind processing (without font imports)
    const cssForTailwind = themeCSSClean
      ? baseCSSClean + "\n\n/* Custom Theme Overrides */\n" + themeCSSClean
      : baseCSSClean;

    const outputPath = join(this.outputDir, "styles", "main.css");

    // Process with Tailwind
    await this.cssProcessor.process(
      cssForTailwind,
      outputPath,
      this.workingDir,
      this.outputDir,
      this.logger,
      signal,
      [candidatesFile],
    );
    signal.throwIfAborted();

    // Read processed CSS and prepend font imports
    const processedCSS = await fs.readFile(outputPath, {
      encoding: "utf-8",
      signal,
    });

    // Theme imports override base imports (if theme has fonts, use only those)
    const finalImports = themeImports.length > 0 ? themeImports : baseImports;

    const finalCSS =
      finalImports.length > 0
        ? finalImports.join("\n") + "\n\n" + processedCSS
        : processedCSS;
    if (finalImports.length > 0) {
      await fs.writeFile(outputPath, finalCSS, {
        encoding: "utf-8",
        signal,
      });
    }

    this.logger.debug("CSS processed successfully with font imports");
    return finalCSS;
  }

  private async writePublicAssets(
    assets: Record<string, string>,
    signal: AbortSignal,
  ): Promise<void> {
    return writePublicAssets(assets, signal, this.outputDir, this.logger);
  }

  private async writeInlineStaticAssets(
    assets: Record<string, string> | undefined,
    signal: AbortSignal,
  ): Promise<void> {
    return writeInlineStaticAssets(assets, signal, this.outputDir, this.logger);
  }
}

/** Tailwind needs the pages before we know the final stylesheet hash. Process
 * only rendered pages, one at a time, without retaining their HTML. Match
 * known local files exactly: leave external and already versioned URLs alone. */
async function versionPageAssets(
  pages: ReadonlySet<string>,
  assets: Record<string, string>,
  stylesheet: string,
  signal: AbortSignal,
): Promise<void> {
  const versions = new Map<string, string>();
  for (const [path, content] of Object.entries(assets)) {
    if (/\.(?:css|m?js)$/.test(path)) {
      versions.set(
        path.startsWith("/") ? path : `/${path}`,
        sha256Hex(content).slice(0, 12),
      );
    }
  }
  versions.set("/styles/main.css", sha256Hex(stylesheet).slice(0, 12));
  const rewriter = new HTMLRewriter().on(
    'script[src], link[rel~="stylesheet"][href], link[rel="modulepreload"][href], link[rel="preload"][as="style"][href], link[rel="preload"][as="script"][href]',
    {
      element(element) {
        const key = element.tagName === "script" ? "src" : "href";
        const path = element.getAttribute(key);
        if (!path) return;
        const version = versions.get(path);
        if (version) element.setAttribute(key, `${path}?v=${version}`);
      },
    },
  );
  for (const file of pages) {
    signal.throwIfAborted();
    const html = await fs.readFile(file, { encoding: "utf8", signal });
    const output = rewriter.transform(html);
    if (output !== html) await fs.writeFile(file, output, { signal });
  }
}

/**
 * Write snapshotted public assets to the output directory.
 *
 * A module function rather than a private method: it needs only the output
 * directory and a logger, and its test previously had to widen the builder to
 * reach it. Asset writing is fiddly enough — safe paths, abort handling — to
 * deserve testing directly rather than through a whole build.
 */
export async function writePublicAssets(
  assets: Record<string, string>,
  signal: AbortSignal,
  outputDir: string,
  logger: Logger,
): Promise<void> {
  signal.throwIfAborted();
  const entries = Object.entries(assets);
  if (entries.length === 0) return;

  logger.debug(`Writing ${entries.length} snapshotted public asset(s)`);
  for (const [assetPath, contentBase64] of entries) {
    signal.throwIfAborted();
    const destPath = resolveSafeOutputFile(outputDir, assetPath);
    await fs.mkdir(dirname(destPath), { recursive: true });
    await fs.writeFile(destPath, Buffer.from(contentBase64, "base64"), {
      signal,
    });
    logger.debug(`Wrote public asset: ${assetPath}`);
  }
}

/**
 * Write in-memory static assets supplied by a SitePackage.
 *
 * Keys are output paths relative to the output directory (leading slash
 * optional); values are file contents as strings. Ensures the parent directory
 * exists, then writes each file.
 *
 * Used by site packages that ship their own static files (canvas scripts,
 * fonts, etc.) without requiring the consuming app to set up a `public/`
 * directory.
 */
export async function writeInlineStaticAssets(
  assets: Record<string, string> | undefined,
  signal: AbortSignal,
  outputDir: string,
  logger: Logger,
): Promise<void> {
  signal.throwIfAborted();
  if (!assets) return;
  const entries = Object.entries(assets);
  if (entries.length === 0) return;

  logger.debug(
    `Writing ${entries.length} inline static asset(s) from SitePackage`,
  );

  const writeResults = await Promise.allSettled(
    entries.map(async ([rawPath, content]) => {
      signal.throwIfAborted();
      const destPath = resolveSafeOutputFile(outputDir, rawPath);
      await fs.mkdir(dirname(destPath), { recursive: true });
      await fs.writeFile(destPath, content, {
        encoding: "utf-8",
        signal,
      });
      logger.debug(`Wrote inline static asset: ${rawPath}`);
    }),
  );
  signal.throwIfAborted();
  const rejectedWrite = writeResults.find(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );
  if (rejectedWrite) throw rejectedWrite.reason;
}

/**
 * Factory function to create a React builder
 */
export function createReactBuilder(
  options: StaticSiteBuilderOptions,
): StaticSiteBuilder {
  return new ReactBuilder(options);
}

/**
 * Collect the classes of HTML in the output that the build did not render as
 * a page, reading directories one at a time.
 */
async function collectOtherPages(
  directory: string,
  rendered: ReadonlySet<string>,
  candidates: TailwindCandidates,
  signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  const entries = await fs.readdir(directory, { withFileTypes: true });
  await entries.reduce<Promise<void>>(async (previous, entry) => {
    await previous;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await collectOtherPages(path, rendered, candidates, signal);
    } else if (entry.name.endsWith(".html") && !rendered.has(path)) {
      candidates.add(await fs.readFile(path, { encoding: "utf-8", signal }));
    }
  }, Promise.resolve());
}

/**
 * hreflang links from a page to every language it is built in, and
 * x-default to the default language's, as absolute URLs. A page built in
 * one language, or a build without a public URL, links none.
 */
function languageLinks(
  alternates: Array<{ language: string; path: string }>,
  siteUrl: string | undefined,
): string {
  const [defaultVersion] = alternates;
  if (!siteUrl || !defaultVersion || alternates.length < 2) return "";
  const base = siteUrl.replace(/\/+$/, "");
  return [...alternates, { ...defaultVersion, language: "x-default" }]
    .map(
      ({ language, path }) =>
        `\n    <link rel="alternate" hreflang="${escapeHtml(language)}" href="${escapeHtml(base + path)}">`,
    )
    .join("");
}

/** The site in a page's language: what the translation gives, else its own. */
function translatedSite(
  site: SiteLayoutInfo,
  translation: SiteMetadataTranslation | undefined,
): SiteLayoutInfo {
  if (!translation) return site;
  return {
    ...site,
    ...(translation.title !== undefined && { title: translation.title }),
    ...(translation.description !== undefined && {
      description: translation.description,
    }),
    ...(translation.copyright !== undefined && {
      copyright: translation.copyright,
    }),
    ...(translation.cta !== undefined && { cta: translation.cta }),
  };
}

/**
 * The site's own preview image (`ogImageId` in its site info), as the absolute
 * URL social crawlers need; none when the site names none or the build did
 * not prepare it.
 */
function siteOgImage(preparedBuild: {
  site: { ogImageId?: string | undefined };
  images: Record<string, { src: string; original?: string | undefined }>;
  siteUrl?: string | undefined;
}): string | undefined {
  const id = preparedBuild.site.ogImageId;
  const image = id ? preparedBuild.images[id] : undefined;
  const src = image?.original ?? image?.src;
  if (!src) return undefined;
  if (/^https?:\/\//i.test(src) || !preparedBuild.siteUrl) return src;
  return `${preparedBuild.siteUrl.replace(/\/+$/, "")}/${src.replace(/^\//, "")}`;
}

/** A path at the site's address; a full URL, or a path with no site address, as it is. */
function absoluteUrl(path: string, siteUrl: string | undefined): string {
  if (/^https?:\/\//i.test(path) || !siteUrl) return path;
  return `${siteUrl.replace(/\/+$/, "")}/${path.replace(/^\//, "")}`;
}
