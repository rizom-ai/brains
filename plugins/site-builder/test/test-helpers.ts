import { createElement as h } from "react";
import { promises as fs } from "fs";
import type { SiteBuilderConfig } from "../src/config";
import type { SiteBuilderServices } from "../src/lib/site-builder";
import type { BuildContext } from "../src/lib/static-site-builder";
import type { SiteViewTemplate } from "../src/lib/site-view-template";
import {
  DEFAULT_SITE_LANGUAGE,
  type BuildRoute,
} from "../src/lib/collect-build-routes";
import type {
  SiteBuildOutputCommitResult,
  SiteBuildOutputLifecycle,
  SiteBuildOutputTarget,
} from "../src/lib/site-build-output-lifecycle";
import type { ServicePluginContext, ServiceRuntime } from "@brains/plugins";
import type { BusContract } from "@brains/contracts";
import type { z } from "@brains/utils/zod";
import type {
  RouteDefinition,
  SiteLayoutInfo,
  SiteMetadata,
} from "@brains/site-composition";
import {
  collectRouteAssets,
  collectRouteScripts,
  jsonObjectSchema,
  routeSourceOf,
  type LayoutComponent,
  type LayoutSlots,
  type SiteImageMap,
} from "@brains/site-engine";

type SiteBuilderConfigOverrides = Partial<SiteBuilderConfig>;

/**
 * Minimal layout for testing
 */
export const TestLayout: LayoutComponent = ({ sections }) => {
  return h("main", {}, sections);
};

/** A fixture route, in English unless it says otherwise. */
export type TestRoute = RouteDefinition &
  Partial<
    Pick<
      BuildRoute,
      "language" | "alternates" | "siteNavigation" | "siteTranslation"
    >
  >;

interface CreateRendererTestContextOptions {
  routes: TestRoute[];
  siteUrl?: string;
  siteConfig: SiteMetadata;
  siteLayoutInfo: SiteLayoutInfo;
  getViewTemplate(name: string): SiteViewTemplate | undefined;
  layouts: Record<string, LayoutComponent>;
  themeCSS?: string;
  headScripts?: string[];
  staticAssets?: Record<string, string>;
  publicAssets?: Record<string, string>;
  images?: SiteImageMap;
  slots?: LayoutSlots;
}

/** Prepare inline fixture content for renderer-only unit tests. */
export interface RendererTestSourceContext {
  routes: TestRoute[];
  siteUrl?: string;
  siteConfig: SiteMetadata;
  getContent(
    route: RouteDefinition,
    section: RouteDefinition["sections"][0],
  ): Promise<unknown>;
  getViewTemplate(name: string): SiteViewTemplate | undefined;
  layouts: Record<string, LayoutComponent>;
  getSiteLayoutInfo(): Promise<SiteLayoutInfo>;
  themeCSS?: string;
  headScripts?: string[];
  staticAssets?: Record<string, string>;
  publicAssets?: Record<string, string>;
  images?: SiteImageMap;
  slots?: LayoutSlots;
}

/** Adapt legacy inline renderer fixtures through the new preparation seam. */
export async function prepareRendererTestContext(
  source: RendererTestSourceContext,
): Promise<BuildContext> {
  const routes = await Promise.all(
    source.routes.map(async (route) => ({
      ...route,
      sections: await Promise.all(
        route.sections.map(async (section) => ({
          ...section,
          content: await source.getContent(route, section),
        })),
      ),
    })),
  );

  return createRendererTestContext({
    routes,
    ...(source.siteUrl !== undefined && { siteUrl: source.siteUrl }),
    siteConfig: source.siteConfig,
    siteLayoutInfo: await source.getSiteLayoutInfo(),
    getViewTemplate: source.getViewTemplate,
    layouts: source.layouts,
    ...(source.themeCSS !== undefined && { themeCSS: source.themeCSS }),
    ...(source.headScripts !== undefined && {
      headScripts: source.headScripts,
    }),
    ...(source.staticAssets !== undefined && {
      staticAssets: source.staticAssets,
    }),
    ...(source.publicAssets !== undefined && {
      publicAssets: source.publicAssets,
    }),
    ...(source.images !== undefined && { images: source.images }),
    ...(source.slots !== undefined && { slots: source.slots }),
  });
}

export function createRendererTestContext(
  options: CreateRendererTestContextOptions,
): BuildContext {
  const staticAssets = {
    ...collectRouteAssets(options.routes, {
      getViewTemplate: options.getViewTemplate,
    }),
    ...options.staticAssets,
  };
  const preparedRoutes = options.routes.map((route) => ({
    id: route.id,
    path: route.path,
    language: route.language ?? DEFAULT_SITE_LANGUAGE,
    ...(route.alternates !== undefined && { alternates: route.alternates }),
    ...(route.siteNavigation !== undefined && {
      siteNavigation: route.siteNavigation,
    }),
    ...(route.siteTranslation !== undefined && {
      siteTranslation: route.siteTranslation,
    }),
    title: route.title,
    ...(route.pageLabel !== undefined && { pageLabel: route.pageLabel }),
    description: route.description,
    layout: route.layout,
    fullscreen: route.sections.some(
      (section) =>
        options.getViewTemplate(section.template)?.fullscreen === true,
    ),
    sections: route.sections.flatMap((section) => {
      if (section.template === "footer") return [];
      const template = options.getViewTemplate(section.template);
      if (typeof template?.renderers.web !== "function" || !section.content) {
        return [];
      }
      const data = jsonObjectSchema.parse(
        template.schema.parse({
          ...jsonObjectSchema.parse(section.content),
          pageTitle: route.title || options.siteConfig.title,
          ...(route.pageLabel !== undefined && {
            pageLabel: route.pageLabel,
          }),
        }),
      );
      return [{ id: section.id, template: section.template, data }];
    }),
    headScripts: collectRouteScripts(
      route,
      { getViewTemplate: options.getViewTemplate },
      staticAssets,
    ),
  }));
  const viewTemplates = Object.fromEntries(
    preparedRoutes
      .flatMap((route) => route.sections)
      .flatMap((section) => {
        const template = options.getViewTemplate(section.template);
        return template ? [[section.template, template] as const] : [];
      }),
  );

  return {
    preparedBuild: {
      buildId: "renderer-test-build",
      preparedAt: "2026-07-22T00:00:00.000Z",
      environment: "preview",
      site: {
        ...options.siteConfig,
        ...options.siteLayoutInfo,
        represents: options.siteLayoutInfo.represents ?? "anchor",
      },
      ...(options.themeCSS !== undefined && { themeCSS: options.themeCSS }),
      images: options.images ?? {},
      staticAssets,
      publicAssets: options.publicAssets ?? {},
      globalHeadScripts: options.headScripts ?? [],
      ...(options.siteUrl !== undefined && { siteUrl: options.siteUrl }),
    },
    routes: routeSourceOf(preparedRoutes),
    viewTemplates,
    layouts: options.layouts,
    ...(options.slots && { slots: options.slots }),
  };
}

/**
 * Create a test config with minimal required fields
 */
export function createTestSiteBuildOutputLifecycle(): SiteBuildOutputLifecycle {
  return {
    begin: async (options): Promise<SiteBuildOutputTarget> => {
      const generationDir = `${options.outputDir}.generation-${options.buildId}`;
      await fs.mkdir(generationDir, { recursive: true });
      return {
        activeOutputDir: options.outputDir,
        generationDir,
        workingDir: `${options.outputDir}.working-${options.buildId}`,
        environmentDir: `${options.outputDir}.generations`,
        buildId: options.buildId,
      };
    },
    commit: async (options): Promise<SiteBuildOutputCommitResult> => {
      await fs.rm(options.target.generationDir, {
        recursive: true,
        force: true,
      });
      return {
        filesGenerated: options.preparedBuild.routes.length + 1,
        manifestPath: `${options.target.activeOutputDir}/.site-build-manifest.json`,
        manifest: {
          version: 1,
          buildId: options.preparedBuild.buildId,
          environment: options.preparedBuild.environment,
          routes: [],
          files: [],
          images: options.preparedBuild.images,
          staticAssets: [],
          publicAssets: [],
          scripts: { global: [], byRoute: {} },
          warnings: options.warnings,
        },
      };
    },
    abort: async (target): Promise<void> => {
      await fs.rm(target.generationDir, { recursive: true, force: true });
    },
  };
}

export function createSiteBuilderServices(
  context: ServicePluginContext,
): SiteBuilderServices {
  return {
    entityService: context.entityService,
    command: context.messaging.command,
    resolveTemplateContent: (templateName, options) =>
      context.templates.resolve(templateName, options),
    getViewTemplate: (name) => context.views.get(name),
    listViewTemplateNames: (): string[] =>
      context.views.list().map((template) => template.name),
    hasSavedContent: async (id, publishedOnly): Promise<boolean> =>
      (await context.entityService.getEntity({
        entityType: "site-content",
        id,
        publishedOnly,
        visibilityScope: "public",
      })) !== null,
    listKeptHereContent: async () => [],
    isCopyStarted: async (): Promise<boolean> => false,
  };
}

export function createTestConfig(
  overrides?: SiteBuilderConfigOverrides,
): SiteBuilderConfig {
  const defaultConfig: SiteBuilderConfig = {
    previewOutputDir: "./dist/site-preview",
    productionOutputDir: "./dist/site-production",
    sharedImagesDir: "./dist/images",
    workingDir: "./.react-work",
    siteInfo: {
      represents: "anchor",
      title: "Test Site",
      description: "Test site for unit tests",
    },
    layouts: {
      default: TestLayout,
    },
    headScripts: [],
    autoRebuild: false, // Disabled for tests
    rebuildDebounce: 5000,
  };

  return {
    ...defaultConfig,
    ...overrides,
  };
}

/**
 * The messaging a site build job uses: a request no plugin answers, so the
 * configured site metadata fallback holds. Each contract asked is named in
 * `asked`.
 */
export function messagingFor(
  asked: string[] = [],
): Pick<ServicePluginContext["messaging"], "request"> {
  const messaging: Pick<ServicePluginContext["messaging"], "request"> = {
    request: async (contract) => {
      asked.push(contract.name);
      return { status: "unavailable" };
    },
  };
  return messaging;
}

/**
 * A class context's answer in the shape the service runtime's answer
 * takes, for a test that drives a site-builder part answering through
 * runtime.answer on a class test context.
 */
export function withRuntimeAnswer<
  T extends {
    readonly messaging: Pick<ServicePluginContext["messaging"], "answer">;
  },
>(context: T): T & Pick<ServiceRuntime, "answer"> {
  return Object.assign(context, {
    answer: ((contract, handler, options): void => {
      // The bus checks the answer against the contract's own schema, as
      // the runtime's answer erases the response type to hand it on.
      const erased: BusContract<typeof contract.schema, z.ZodType> = contract;
      context.messaging.answer(
        erased,
        async (request, { sender }): Promise<unknown> =>
          handler({ request, sender }),
        options?.everyProcess === true ? { everyProcess: true } : undefined,
      );
    }) satisfies ServiceRuntime["answer"],
  });
}
