import { storedContentRestateContract } from "@brains/contracts";
import {
  restateSectionContent,
  savedSectionBody,
} from "./lib/restate-section-content";
import { startSectionCopy } from "./lib/start-section-copy";
import { z } from "@brains/utils/zod";
import { access } from "node:fs/promises";
import { join } from "node:path";
import {
  siteBuildRequestContract,
  siteEntryLinksContract,
  siteHeadScriptsContract,
} from "@brains/contracts";
import {
  defineServicePlugin,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  SYSTEM_CHANNELS,
  initialSyncCompletedChannel,
  internalFullScope,
  serviceRuntime,
  withJobHandlers,
  withStaticSiteOutput,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import {
  siteBuilderPagesContract,
  siteBuilderSlotsContract,
  siteMetadataUpdatedChannel,
  type RouteDefinition,
} from "@brains/site-composition";
import { RouteRegistry, UISlotRegistry } from "@brains/site-engine";
import type { Logger } from "@brains/utils/logger";
import { SiteBuilder, type SiteBuilderServices } from "./lib/site-builder";
import { RebuildManager } from "./lib/auto-rebuild";
import { siteWorkspaceUrls } from "./lib/site-overview";
import { setupRouteHandlers } from "./lib/route-handlers";
import { layoutCopyPage, layoutCopyPages } from "./lib/layout-copy";
import { registerConfigRoutes } from "./lib/route-helpers";
import { siteBuildJob } from "./handlers/siteBuildJobHandler";
import { navigationDataSource } from "./datasources/navigation-datasource";
import { resolveSiteMetadata } from "./lib/site-metadata";
import { SiteBuildStatusService } from "./lib/site-build-status";
import {
  SiteWorkspaceProvider,
  buildProduction,
  requestPreviewBuild,
  requestProductionBuild,
} from "./lib/site-workspace";
import { registerSiteHealthWidget } from "./lib/dashboard-widget";
import {
  siteBuilderConfigSchema,
  type SiteBuilderConfig,
  type SiteBuilderConfigInput,
} from "./config";

export type { SiteBuilderConfig, SiteBuilderConfigInput };

/** What the site builder holds while it runs, built once when it registers. */
export interface SiteBuilderState {
  readonly routes: RouteRegistry;
  readonly builder: SiteBuilder;
  readonly status: SiteBuildStatusService;
  readonly rebuilds: RebuildManager;
  readonly workspace: SiteWorkspaceProvider;
  /** Every page's head scripts: the site package's own, then each plugin's. */
  getHeadScripts(): Promise<string[]>;
  /** Pages of other brains' entries this brain links to, by address. */
  getEntryLinks(): Promise<Record<string, string>>;
  /** The pages plugins add to one build, such as forms defined in content. */
  getPages(): Promise<RouteDefinition[]>;
  /** The layout slots plugins fill for one build. */
  getSlots(): Promise<UISlotRegistry>;
  /** The agent instructions naming the site. */
  instructions(): Promise<string>;
  /** The site's metadata, domain and URLs, for the brain://site resource. */
  siteResource(): Promise<string>;
  /** Every registered view template, for the site://templates resource. */
  viewTemplatesResource(): string;
}

/** What a test hands the package to watch it set up. */
export interface SiteBuilderDeps {
  /** Told the state once setup has built it. */
  onSetup?: ((state: SiteBuilderState) => void) | undefined;
}

/**
 * A start, an upgrade included, may bring new renderer code that the input
 * fingerprint cannot see; the renderer identity is fresh per process, so a
 * requested build renders again. A package whose state a page renders from
 * asks for the same after that state changes. Every environment that
 * already has an output is built again; one never built stays untouched.
 */
async function rebuildBuiltOutputs(
  config: SiteBuilderConfig,
  rebuilds: RebuildManager,
): Promise<void> {
  const outputs = [
    ["production", config.productionOutputDir],
    ["preview", config.previewOutputDir],
  ] as const;
  const built = await Promise.all(
    outputs.map(async ([environment, dir]) => ({
      environment,
      exists: await access(join(dir, "index.html")).then(
        () => true,
        () => false,
      ),
    })),
  );
  for (const { environment, exists } of built) {
    if (exists) rebuilds.requestBuild(environment);
  }
}

/** The site's metadata, as the brain://site resource and the instructions read it. */
function siteDescription(
  runtime: ServiceRuntime,
  config: SiteBuilderConfig,
): {
  instructions(): Promise<string>;
  resource(): Promise<string>;
} {
  return {
    instructions: async (): Promise<string> => {
      const siteMetadata = await resolveSiteMetadata(
        runtime.messaging,
        config.siteInfo,
      );
      const parts = [
        `**Title:** ${siteMetadata.title}`,
        `**Description:** ${siteMetadata.description}`,
        runtime.domain && `**Domain:** ${runtime.domain}`,
        runtime.siteUrl && `**URL:** ${runtime.siteUrl}`,
      ].filter(Boolean);
      return `## Your Site\n${parts.join("\n")}`;
    },
    resource: async (): Promise<string> => {
      const siteMetadata = await resolveSiteMetadata(
        runtime.messaging,
        config.siteInfo,
      );
      return JSON.stringify(
        {
          ...siteMetadata,
          domain: runtime.domain,
          siteUrl: runtime.siteUrl,
          previewUrl: runtime.previewUrl,
        },
        null,
        2,
      );
    },
  };
}

/** Build the site builder's pipeline, as its class built it when it registered. */
async function setUpSiteBuilder(
  runtime: ServiceRuntime,
  config: SiteBuilderConfig,
  onCleanup: (cleanup: () => void | Promise<void>) => void,
): Promise<SiteBuilderState> {
  const logger: Logger = runtime.logger;
  const routes = new RouteRegistry(logger);
  runtime.dataSource(
    navigationDataSource(routes, logger.child("NavigationDataSource")),
    { asWritten: true },
  );

  const status = new SiteBuildStatusService(
    runtime.classRuntimeState,
    runtime.jobs,
  );
  await status.initialize();

  setupRouteHandlers(
    runtime,
    routes,
    logger,
    config.languages,
    layoutCopyPage(config.layoutCopy),
  );

  for (const [name, template] of Object.entries(config.templates ?? {})) {
    runtime.template(name, template);
  }
  if (config.routes) {
    registerConfigRoutes(config.routes, "site-builder", routes);
  }

  // Which sections' text is the brain's alone, by `route:section`. Read by the
  // worker that builds, written where the shell boots.
  const startedCopy = runtime.classRuntimeState.scoped({
    namespace: "site-builder.section-copy",
    schema: z.object({ startedAt: z.iso.datetime() }),
  });
  const isCopyStarted = async (id: string): Promise<boolean> =>
    Boolean(await startedCopy.get(id));

  const services: SiteBuilderServices = {
    entityService: runtime.entityReads,
    command: runtime.messaging.command,
    resolveTemplateContent: (templateName, options) =>
      runtime.resolveTemplate(templateName, options),
    getViewTemplate: (name) => runtime.views.get(name),
    listViewTemplateNames: (): string[] =>
      runtime.views.list().map((template) => template.name),
    hasSavedContent: async (id, publishedOnly): Promise<boolean> =>
      (await runtime.entityReads.getEntity({
        entityType: "site-content",
        id,
        publishedOnly,
        visibilityScope: "public",
      })) !== null,
    listKeptHereContent: async () =>
      (
        await runtime.entityReads.listEntities({
          entityType: "site-content",
          options: {
            filter: {
              visibilityScope: internalFullScope(
                "name the section texts a build leaves out",
              ),
            },
          },
        })
      ).flatMap(({ id, visibility, fromBrains }) =>
        visibility === "public" && fromBrains?.length
          ? [{ id, fromBrains }]
          : [],
      ),
    isCopyStarted,
  };
  const builder = SiteBuilder.createFresh(
    logger.child("SiteBuilder"),
    services,
    routes,
    { getProfile: () => runtime.identity.getProfile() },
    undefined,
    runtime.entityDisplay,
  );

  const rebuilds = new RebuildManager(
    config,
    { answer: runtime.answer, jobs: runtime.jobs },
    "site-builder",
    logger,
    status,
  );
  const workspace = new SiteWorkspaceProvider({
    messaging: runtime.messaging,
    ...siteWorkspaceUrls(runtime),
    previewRequiresLogin: runtime.previewRequiresLogin,
    studio: runtime.studio,
    config,
    routeRegistry: routes,
    statusService: status,
    requestBuild: (environment): void => {
      rebuilds.requestBuild(environment);
    },
    entityReads: runtime.entityReads,
    displayTitle: (entity): string | undefined =>
      runtime.entityShapes.displayTitle(entity),
    entityDisplay: runtime.entityDisplay,
  });

  if (config.autoRebuild) {
    logger.debug("Auto-rebuild enabled");
    rebuilds.setupAutoRebuild();
  }

  // At boot, before startup content settles, every section's saved copy is
  // brought to the layout its template writes now, quietly
  // (docs/external-plugin-authoring.md, The stored format). Answered where the shell boots.
  if (!runtime.executionOnly)
    runtime.answer(storedContentRestateContract, async () => ({
      restated: await restateSectionContent({
        // The layout's words are started and laid out as a page's section.
        routes: () => [
          ...routes.list(),
          ...layoutCopyPages(config.layoutCopy, config.languages),
        ],
        savedBody: savedSectionBody(runtime.entityReads),
        // A template without a formatter lays out no saved copy.
        layOut: (template, body) =>
          runtime.layOutTemplate(template, body) ?? body,
        restate: (id, body) =>
          runtime.entityMutations.restateEntity({
            entityType: "site-content",
            id,
            body,
          }),
        warn: (message, context) => logger.warn(message, context),
      }),
    }));

  // Rebuilt once startup content has settled, so a queued startup import
  // is in the site before it renders.
  runtime.listen(SYSTEM_CHANNELS.startupContentSettled, async () => {
    // Only now is it known which texts the brain has: before its content is
    // imported, every section would look as if it had none.
    if (!runtime.executionOnly) {
      const written = await startSectionCopy({
        // The layout's words are started and laid out as a page's section.
        routes: () => [
          ...routes.list(),
          ...layoutCopyPages(config.layoutCopy, config.languages),
        ],
        isStarted: isCopyStarted,
        remember: (id) =>
          startedCopy.set(id, { startedAt: new Date().toISOString() }),
        hasText: async (id) =>
          (await runtime.entityReads.getEntityRaw({
            entityType: "site-content",
            id,
            visibilityScope: internalFullScope(
              "a section text at any visibility is the brain's own",
            ),
          })) !== null,
        // As a build reads it, the section's own defaults filled in.
        write: async (template, content) =>
          runtime.templateText(
            template,
            await runtime.resolveTemplate(template, { fallback: content }),
          ),
        create: async (id, content) => {
          await runtime.entityWrites.createEntity({
            entity: {
              id,
              entityType: "site-content",
              content,
              metadata: {},
              visibility: "public",
            },
          });
        },
        warn: (message, context) => logger.warn(message, context),
      });
      if (written.length > 0)
        logger.info("Wrote the site's default texts to the brain", {
          sections: written,
        });
    }
    await rebuildBuiltOutputs(config, rebuilds);
  });

  // A startup import that failed never settles the startup content, yet the
  // renderer may have changed: build again from what is stored, so a deploy
  // never leaves production on the pages the previous version built.
  runtime.listen(initialSyncCompletedChannel, async ({ payload }) => {
    if (payload.success) return;
    logger.warn(
      `Startup import failed (${payload.error}); building the site again from stored content`,
    );
    await rebuildBuiltOutputs(config, rebuilds);
  });

  // Builds follow entity changes on their own; a package whose other state
  // a page renders from asks for one when that state changes. Answered in
  // the web process, which schedules builds.
  runtime.answer(siteBuildRequestContract, async ({ request }) => {
    logger.info(`Site build requested: ${request.reason}`);
    await rebuildBuiltOutputs(config, rebuilds);
  });

  const description = siteDescription(runtime, config);
  // Registered again when site metadata changes, so the prompt stays fresh.
  runtime.listen(siteMetadataUpdatedChannel, async () => {
    runtime.instructions(await description.instructions());
  });

  registerSiteHealthWidget(runtime, workspace);
  runtime.ready(async () => {
    await workspace.registerStudioWorkspace();
  });

  // Run last first when the package shuts down: the workspace comes off
  // Studio, pending rebuilds stop, then running builds are cancelled.
  onCleanup(() => builder.cancelActiveBuilds());
  onCleanup(() => rebuilds.dispose());
  onCleanup(() => workspace.unregisterStudioWorkspace());

  return {
    routes,
    builder,
    status,
    rebuilds,
    workspace,
    // Asked at build time, so they reach the worker whatever order plugins
    // registered in.
    getHeadScripts: async (): Promise<string[]> => {
      const collection = await runtime.messaging.gather(
        siteHeadScriptsContract,
        {},
      );
      const contributed =
        collection.status === "answered" ? collection.answers : [];
      return [...config.headScripts, ...contributed];
    },
    getEntryLinks: async (): Promise<Record<string, string>> => {
      const collection = await runtime.messaging.gather(
        siteEntryLinksContract,
        {},
      );
      return collection.status === "answered"
        ? Object.assign({}, ...collection.answers)
        : {};
    },
    getPages: async (): Promise<RouteDefinition[]> => {
      const collection = await runtime.messaging.gather(
        siteBuilderPagesContract,
        {},
      );
      return collection.status === "answered" ? collection.answers.flat() : [];
    },
    getSlots: async (): Promise<UISlotRegistry> => {
      const collection = await runtime.messaging.gather(
        siteBuilderSlotsContract,
        {},
      );
      const slots = new UISlotRegistry();
      const answers =
        collection.status === "answered" ? collection.answers : [];
      for (const { slotName, pluginId, render, priority } of answers.flat())
        slots.register(slotName, {
          pluginId,
          render,
          ...(priority !== undefined && { priority }),
        });
      return slots;
    },
    instructions: description.instructions,
    siteResource: description.resource,
    viewTemplatesResource: (): string =>
      JSON.stringify(
        runtime.views.list().map((t) => ({
          name: t.name,
          description: t.description,
          hasWebRenderer: !!t.renderers.web,
        })),
        null,
        2,
      ),
  };
}

/**
 * The brain's static site: the routes it serves, the templates that fill
 * them and the builds that write them out, to the directories the runtime's
 * HTTP host serves.
 */
export function createSiteBuilderPackage(
  deps: SiteBuilderDeps = {},
): ServicePackageDefinition<typeof siteBuilderConfigSchema> {
  const service = defineServicePlugin(
    {
      id: "site-builder",
      config: siteBuilderConfigSchema,
      setup: async (context): Promise<SiteBuilderState> => {
        const state = await setUpSiteBuilder(
          serviceRuntime(context),
          context.config,
          context.lifecycle.onCleanup,
        );
        deps.onSetup?.(state);
        return state;
      },
    },
    {
      instructions: ({ state }) => state.instructions(),
      // The agent's builds, the Studio buttons' actions: a preview only
      // where the brain has one.
      operations: (context) => {
        const { config, state } = context;
        const requestBuild = (environment: "preview" | "production"): void =>
          state.rebuilds.requestBuild(environment);
        return [
          ...(config.previewOutputDir
            ? [
                state.workspace.buildPreview.bind(context, ({ permissions }) =>
                  requestPreviewBuild(requestBuild, permissions),
                ),
              ]
            : []),
          buildProduction.bind(context, () =>
            requestProductionBuild(requestBuild),
          ),
        ];
      },
      resources: ({ state }) => ({
        "Site Metadata": {
          uri: "brain://site",
          description: "Site metadata — title, description, domain, URLs",
          mimeType: "application/json",
          read: (): Promise<string> => state.siteResource(),
        },
        "Site Routes": {
          uri: "site://routes",
          description: "All registered routes with sections and templates",
          mimeType: "application/json",
          read: (): string =>
            JSON.stringify(
              state.routes.list().map((route) => ({
                id: route.id,
                path: route.path,
                title: route.title,
                description: route.description,
                sections: route.sections.map((s) => ({
                  id: s.id,
                  template: s.template,
                })),
              })),
              null,
              2,
            ),
        },
        "View Templates": {
          uri: "site://templates",
          description: "All registered view templates",
          mimeType: "application/json",
          read: (): string => state.viewTemplatesResource(),
        },
      }),
    },
  );
  return withStaticSiteOutput(
    withJobHandlers<typeof siteBuilderConfigSchema, SiteBuilderState>(
      service,
      (context) => {
        const runtime = serviceRuntime(context);
        const { config, state } = context;
        return [
          siteBuildJob(
            runtime.logger.child("SiteBuildJobHandler"),
            runtime.messaging,
            {
              siteBuilder: state.builder,
              layouts: config.layouts ?? {},
              defaultSiteConfig: config.siteInfo,
              sharedImagesDir: config.sharedImagesDir,
              siteUrl: runtime.siteUrl,
              previewUrl: runtime.previewUrl,
              localSiteUrl: runtime.localSiteUrl,
              preferLocalUrls: runtime.preferLocalUrls,
              themeCSS: config.themeCSS,
              getSlots: () => state.getSlots(),
              getHeadScripts: () => state.getHeadScripts(),
              getEntryLinks: () => state.getEntryLinks(),
              getPages: () => state.getPages(),
              ...(config.staticAssets && {
                staticAssets: config.staticAssets,
              }),
              ...(config.installable && {
                installable: config.installable,
              }),
              ...(config.languages && { languages: config.languages }),
              ...(config.layoutCopy && { layoutCopy: config.layoutCopy }),
              statusService: state.status,
            },
          ),
        ];
      },
    ),
    ({ config }) => ({
      productionOutputDir: config.productionOutputDir,
      previewOutputDir: config.previewOutputDir,
      sharedImagesDir: config.sharedImagesDir,
    }),
  );
}
