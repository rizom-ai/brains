import {
  defineEntityCatalog,
  defineStudioWorkspace,
  defineAction,
  workspaceActionOf,
  type ActionDefinition,
  type OperatorCaller,
  type OperatorRegionBlock,
  type OperatorViewBlock,
  type StudioWorkspaceDefinition,
  type WorkspaceActionDefinition,
} from "@brains/sdk/services";
import {
  AUTH_USER_ROLES,
  previewLoginAdmits,
  type AuthAdminRole,
} from "@brains/contracts";
import { defineEntity, type EntityDefinition } from "@brains/sdk/entities";
import type {
  ServiceClassMessaging,
  ServiceRuntime,
  ServiceStudio,
} from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { RouteRegistry } from "@brains/site-engine";
import { z } from "@brains/utils/zod";
import type { SiteBuilderConfig } from "../config";
import {
  recentSiteBuildSchema,
  siteBuildEnvironmentSchema,
  siteBuildEnvironmentStatusSchema,
  type SiteBuildEnvironment,
  type SiteBuildStatusService,
} from "./site-build-status";
import {
  readSitePublicationStatus,
  sitePublicationStatusSchema,
} from "./site-publication-status";
import { resolveSiteMetadata } from "./site-metadata";
import { publicationFacts, renderDetailFacts } from "./site-workspace-facts";
import {
  buildHistory,
  siteChanges,
  siteHeadline,
  type SiteEntryCandidate,
} from "./site-overview";

export const siteWorkspaceActionSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{ type: z.ZodLiteral<"build-preview"> }>,
    z.ZodObject<{
      type: z.ZodLiteral<"build-production">;
      confirmed: z.ZodLiteral<true>;
    }>,
  ],
  "type"
> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("build-preview") }),
  z.object({
    type: z.literal("build-production"),
    confirmed: z.literal(true),
  }),
]);

export type SiteWorkspaceAction = z.output<typeof siteWorkspaceActionSchema>;

const buildEnvironmentSchema: z.ZodObject<
  (typeof siteBuildEnvironmentStatusSchema)["shape"] & {
    publication: typeof sitePublicationStatusSchema;
  }
> = z.object({
  ...siteBuildEnvironmentStatusSchema.shape,
  publication: sitePublicationStatusSchema,
});
const siteChangesSchema: z.ZodObject<{
  total: z.ZodNumber;
  entries: z.ZodArray<
    z.ZodObject<{
      entityType: z.ZodString;
      typeLabel: z.ZodString;
      id: z.ZodString;
      title: z.ZodString;
      change: z.ZodEnum<{ new: "new"; edited: "edited" }>;
    }>
  >;
}> = z.object({
  total: z.number().int().nonnegative(),
  entries: z.array(
    z.object({
      entityType: z.string().min(1),
      typeLabel: z.string(),
      id: z.string().min(1),
      title: z.string(),
      change: z.enum(["new", "edited"]),
    }),
  ),
});

/** The entries a site shows, which its changes link to in Studio. */
const siteEntries = defineEntityCatalog({
  id: "site-entries",
  label: "Site entries",
});

const siteWorkspaceDataSchema: z.ZodObject<{
  site: z.ZodObject<{
    title: z.ZodString;
    previewUrl: z.ZodOptional<z.ZodString>;
    liveUrl: z.ZodOptional<z.ZodString>;
  }>;
  automation: z.ZodObject<{
    autoRebuild: z.ZodBoolean;
    debounceMs: z.ZodNumber;
    defaultEnvironment: typeof siteBuildEnvironmentSchema;
  }>;
  environments: z.ZodArray<typeof buildEnvironmentSchema>;
  recentBuilds: z.ZodArray<typeof recentSiteBuildSchema>;
  routes: z.ZodArray<
    z.ZodObject<{ id: z.ZodString; path: z.ZodString; title: z.ZodString }>
  >;
  changes: typeof siteChangesSchema;
}> = z.object({
  site: z.object({
    title: z.string().min(1),
    previewUrl: z.string().url().optional(),
    liveUrl: z.string().url().optional(),
  }),
  automation: z.object({
    autoRebuild: z.boolean(),
    debounceMs: z.number().int().nonnegative(),
    defaultEnvironment: siteBuildEnvironmentSchema,
  }),
  environments: z.array(buildEnvironmentSchema),
  recentBuilds: z.array(recentSiteBuildSchema),
  routes: z.array(
    z.object({ id: z.string().min(1), path: z.string(), title: z.string() }),
  ),
  changes: siteChangesSchema,
});

export type SiteWorkspaceSnapshot = z.output<typeof siteWorkspaceDataSchema>;

const actionOutputSchema: z.ZodObject<{
  accepted: z.ZodLiteral<true>;
  environment: z.ZodEnum<{ preview: "preview"; production: "production" }>;
}> = z.object({
  accepted: z.literal(true),
  environment: z.enum(["preview", "production"]),
});
type BuildOutcome = z.output<typeof actionOutputSchema>;
type BuildAction<TName extends string> = ActionDefinition<
  TName,
  z.ZodObject<Record<never, never>>,
  typeof actionOutputSchema
>;

const BUILD_ROUTING =
  "Run it whenever the user asks to build, rebuild or publish the site; every repeated request, such as 'build it again', needs a fresh run. Never say a build was started unless this turn ran it. On success report only that the build was requested. It runs in the background; accepted does not mean built or published.";

/**
 * Who may build the preview: whoever can open it. A preview behind the login
 * opens only for the roles the login admits, so only they are offered its
 * build; a public preview is every Trusted member's to build.
 */
function previewBuildPermission(previewRequiresLogin: boolean): AuthAdminRole {
  if (!previewRequiresLogin) return "trusted";
  return (
    [...AUTH_USER_ROLES]
      .reverse()
      .find((role) => role !== "public" && previewLoginAdmits(role)) ?? "admin"
  );
}

/** The preview build, offered to and run for who {@link previewBuildPermission} names. */
function buildPreviewFor(
  previewRequiresLogin: boolean,
): BuildAction<"build-preview"> {
  return defineAction({
    name: "build-preview",
    description: `Build the preview site from the brain's current content. ${BUILD_ROUTING}`,
    permission: previewBuildPermission(previewRequiresLogin),
    input: z.object({}),
    output: actionOutputSchema,
  });
}
export const buildProduction: BuildAction<"build-production"> = defineAction({
  name: "build-production",
  description: `Build and publish the production site. ${BUILD_ROUTING} With a preview, build-preview is the default; production only when asked.`,
  permission: "admin",
  confirmation: {
    kind: "static",
    message:
      "Publish a new live version from current eligible public entries? Studio builds it separately from the preview and excludes drafts.",
  },
  input: z.object({}),
  output: actionOutputSchema,
});

/** A preview build, for a caller who may change the site's settings. */
export function requestPreviewBuild(
  requestBuild: (environment: SiteBuildEnvironment) => void,
  permissions: {
    allows(entity: typeof siteInfoEntity, operation: "update"): boolean;
  },
): BuildOutcome {
  if (!permissions.allows(siteInfoEntity, "update")) {
    throw new Error("Preview site build requires update permission");
  }
  requestBuild("preview");
  return { accepted: true, environment: "preview" };
}

/** A production build; its action has asked first. */
export function requestProductionBuild(
  requestBuild: (environment: SiteBuildEnvironment) => void,
): BuildOutcome {
  requestBuild("production");
  return { accepted: true, environment: "production" };
}

// Offered in ⌘K, from any page.
function buildPreviewActionOf(
  buildPreview: BuildAction<"build-preview">,
): BuildPreviewAction {
  return workspaceActionOf(buildPreview, {
    label: "Build preview",
    palette: true,
  });
}
type BuildPreviewAction = WorkspaceActionDefinition<
  "build-preview",
  z.ZodObject<Record<never, never>>,
  typeof actionOutputSchema
>;
const buildProductionAction = workspaceActionOf(buildProduction, {
  label: "Build production",
});
type SiteActionDefinition = BuildPreviewAction | typeof buildProductionAction;
type SiteWorkspaceDefinition = StudioWorkspaceDefinition<
  "site",
  typeof siteWorkspaceDataSchema,
  readonly [BuildPreviewAction, typeof buildProductionAction]
>;
type SiteRegionBlock = OperatorRegionBlock<SiteActionDefinition>;

/** How many routes the workspace shows before summarising the remainder. */
const ROUTE_PREVIEW_COUNT = 8;

/**
 * A handle to the site-info record, for the settings link and the permission
 * checks below: never registered and never read through. Its stored form is
 * the one @brains/site-info declares.
 */
const siteInfoEntity: EntityDefinition<
  "site-info",
  z.ZodObject<Record<never, never>>
> = defineEntity({
  type: "site-info",
  purpose: "Site identity and navigation settings",
  metadata: z.object({}),
});

function activeBuildProgress(
  environment: SiteWorkspaceSnapshot["environments"][number],
): Extract<OperatorViewBlock, { type: "progress" }> {
  return {
    type: "progress",
    id: `${environment.environment}-build`,
    label: `${environment.environment} build`,
    state: environment.active?.state ?? "active",
    startedAt: environment.active?.startedAt ?? environment.active?.requestedAt,
    tone: "neutral",
  };
}

function buildTime(iso: string): string {
  return (
    new Date(iso).toLocaleString("en-GB", {
      dateStyle: "medium",
      timeStyle: "medium",
      timeZone: "UTC",
    }) + " UTC"
  );
}

function buildFailureNotice(
  environment: SiteWorkspaceSnapshot["environments"][number],
): SiteRegionBlock[] {
  const failure = environment.lastFailure;
  if (!failure) return [];
  const failedAt = Date.parse(failure.completedAt);
  if (
    environment.lastSuccess &&
    Date.parse(environment.lastSuccess.completedAt) >= failedAt
  )
    return [];
  // A cancelled retry leaves the failure unresolved and the same version on display.
  const preview = environment.environment === "preview";
  const { publication } = environment;
  const version = preview ? "preview" : "live site";
  return [
    {
      type: "notice",
      id: `${environment.environment}-failure`,
      tone: "warn",
      title: `${preview ? "Preview" : "Production"} build failed on ${buildTime(failure.completedAt)}`,
      text:
        publication.state === "published"
          ? `The ${version} still shows the earlier build from ${buildTime(publication.publishedAt)}.`
          : publication.state === "unreadable"
            ? `The current ${version} version could not be verified.`
            : `No ${version} has been published yet.`,
      details: [
        `Completed: ${failure.completedAt}\nJob: ${failure.jobId}`,
        ...(publication.state === "published"
          ? [`Serving build: ${publication.buildId}`]
          : []),
        failure.message,
      ],
    },
  ];
}

/** The Site page, offering the preview build as the brain permits it. */
function defineSiteWorkspace(
  buildPreviewAction: BuildPreviewAction,
): SiteWorkspaceDefinition {
  return defineStudioWorkspace({
    id: "site",
    label: "Site",
    description: "Your website: what is live, and what is new since.",
    keywords: ["Site settings", "Website preview", "Live site"],
    permission: "trusted",
    section: "publish",
    entityCatalog: siteEntries,
    data: siteWorkspaceDataSchema,
    actions: [buildPreviewAction, buildProductionAction],
    refresh: ({ data }) =>
      data.environments.some((environment) => environment.active)
        ? 1_000
        : undefined,
    view: ({ data }) => {
      const active = data.environments.some(
        (environment) => environment.active,
      );
      const preview = data.environments.find(
        (environment) => environment.environment === "preview",
      );
      const hasProduction = data.environments.some(
        (environment) => environment.environment === "production",
      );
      const failures = data.environments.flatMap(buildFailureNotice);
      const previewFailed = failures.some(
        (notice) => notice.id === "preview-failure",
      );
      const previewUrl =
        preview && (!previewFailed || preview.publication.state === "published")
          ? data.site.previewUrl
          : undefined;
      const live = data.environments.find(
        (environment) => environment.environment === "production",
      )?.publication;
      const liveUrl =
        failures.length && live?.state !== "published"
          ? undefined
          : data.site.liveUrl;
      const shown = previewUrl ?? liveUrl;
      const headline = siteHeadline(
        data.environments.map((environment) => ({
          environment: environment.environment,
          publishedAt:
            environment.publication.state === "published"
              ? environment.publication.publishedAt
              : undefined,
        })),
        data.changes.total,
      );
      // When the live site last changed, under the sentence that compares it.
      const liveSince =
        live?.state === "published"
          ? `Last published ${new Date(live.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}.`
          : "Publishing makes eligible public entries live. Drafts stay in preview.";
      const links: Extract<OperatorViewBlock, { type: "links" }>["items"] = [
        ...(previewUrl
          ? [
              {
                label: "Open preview",
                target: { external: previewUrl },
              },
            ]
          : []),
        ...(liveUrl
          ? [
              {
                label: "Open live site",
                target: { external: liveUrl },
              },
            ]
          : []),
        {
          label: "Edit site settings",
          target: { entity: siteInfoEntity, id: "site-info" },
        },
      ];
      const routesTable: Extract<OperatorViewBlock, { type: "table" }> = {
        type: "table",
        id: "routes",
        empty: "No site routes are configured.",
        columns: [
          { key: "title", label: "Route" },
          { key: "path", label: "Path" },
        ],
        rows: data.routes.slice(0, ROUTE_PREVIEW_COUNT).map((route) => ({
          id: route.id,
          cells: { title: route.title, path: route.path },
          compact: { title: route.title, metadata: [route.path] },
        })),
      };
      return {
        title: "Site",
        ...(data.site.liveUrl
          ? { facts: [{ label: new URL(data.site.liveUrl).host }] }
          : {}),
        ...(hasProduction
          ? {
              primaryAction: {
                action: buildProductionAction,
                label: "Publish site",
                input: {},
                disabled: active,
              },
            }
          : {}),
        blocks: [
          ...failures,
          {
            type: "columns",
            id: "site-hero",
            primary: shown
              ? [
                  {
                    type: "webpage",
                    id: "site-page",
                    title: `${previewUrl ? "Preview" : "Live site"} of ${data.site.title}`,
                    url: shown,
                    caption: new URL(shown).hostname,
                    tag: previewUrl
                      ? previewFailed
                        ? "Previous preview"
                        : "Preview"
                      : "Live",
                  },
                ]
              : [],
            aside: [
              {
                type: "notice",
                id: "site-headline",
                title:
                  previewFailed && live?.state === "published"
                    ? "Changes since the last publication"
                    : headline,
                text: liveSince,
              },
              ...(data.changes.entries.length > 0
                ? [
                    {
                      type: "list" as const,
                      id: "site-changes",
                      presentation: "activity" as const,
                      empty: "Nothing has changed since the live site.",
                      items: data.changes.entries.map((entry) => ({
                        id: `${entry.entityType}:${entry.id}`,
                        title: entry.title,
                        metadata: [
                          entry.change === "new"
                            ? `New · ${entry.typeLabel}`
                            : `Edited · ${entry.typeLabel}`,
                        ],
                        tone:
                          entry.change === "new"
                            ? ("good" as const)
                            : ("neutral" as const),
                        link: {
                          catalog: siteEntries,
                          entityType: entry.entityType,
                          id: entry.id,
                        },
                      })),
                    },
                  ]
                : []),
              { type: "links", id: "site-links", items: links },
              ...(preview
                ? [
                    {
                      type: "actions" as const,
                      id: "site-preview-actions",
                      items: [
                        {
                          action: buildPreviewAction,
                          input: {},
                          disabled: active,
                        },
                      ],
                    },
                  ]
                : []),
            ],
          },
          ...data.environments.flatMap((environment) =>
            environment.active ? [activeBuildProgress(environment)] : [],
          ),
          {
            type: "card",
            id: "site-builds",
            label: "Builds",
            blocks: [
              {
                type: "list",
                id: "site-build-history",
                presentation: "activity",
                empty: "No site builds have completed yet.",
                items: buildHistory(data.recentBuilds),
              },
            ],
          },
          {
            type: "card",
            id: "site-technical",
            label: "Technical",
            presentation: "disclosure",
            metadata: ["Routes, automatic rebuild, environments"],
            blocks: [
              ...data.environments.map(
                (
                  environment,
                ): Extract<OperatorViewBlock, { type: "key-values" }> => ({
                  type: "key-values",
                  id: `${environment.environment}-render-details`,
                  items: [
                    {
                      label: "Environment",
                      value:
                        environment.environment === "preview"
                          ? "Preview"
                          : "Live site",
                    },
                    ...publicationFacts(environment.publication),
                    ...renderDetailFacts(environment),
                  ],
                }),
              ),
              {
                type: "key-values",
                id: "automation",
                items: [
                  {
                    label: "Automatic rebuild",
                    value: data.automation.autoRebuild,
                  },
                  {
                    label: "Debounce",
                    value: `${data.automation.debounceMs} ms`,
                  },
                  {
                    label: "Default environment",
                    value: data.automation.defaultEnvironment,
                  },
                ],
              },
              routesTable,
              ...(data.routes.length > ROUTE_PREVIEW_COUNT
                ? [
                    {
                      type: "notice" as const,
                      id: "routes-remainder",
                      text: `${data.routes.length - ROUTE_PREVIEW_COUNT} further routes are configured.`,
                    },
                  ]
                : []),
            ],
          },
        ],
      };
    },
  });
}

export interface SiteWorkspaceProviderOptions {
  /** The bus the site's metadata is asked over. */
  messaging: Pick<ServiceClassMessaging, "request">;
  siteUrl: string | undefined;
  previewUrl: string | undefined;
  /** Whether the preview opens only after a login, so only for who it admits. */
  previewRequiresLogin: boolean;
  /** Studio, which hosts the workspace once the brain is ready. */
  studio: ServiceStudio;
  config: SiteBuilderConfig;
  routeRegistry: RouteRegistry;
  statusService: SiteBuildStatusService;
  requestBuild: (environment: SiteBuildEnvironment) => void;
  /** The brain's entries, read for what changed since the live site. */
  entityReads: Pick<
    ServiceRuntime["entityReads"],
    "getEntityTypes" | "getEntityTypeConfig" | "listEntities"
  >;
  /** An entry's title as Studio shows it. */
  displayTitle: (entity: BaseEntity) => string | undefined;
  /** What the site calls each type ("Field note" for posts). */
  entityDisplay?:
    Readonly<Record<string, { label?: string | undefined }>> | undefined;
}

/** How many of each type's latest entries are read for changes. */
const CHANGE_CANDIDATES_PER_TYPE = 20;

export class SiteWorkspaceProvider {
  private readonly options: SiteWorkspaceProviderOptions;
  /** The preview build, as this brain's preview login permits it. */
  readonly buildPreview: BuildAction<"build-preview">;
  private readonly buildPreviewAction: BuildPreviewAction;
  private readonly workspace: SiteWorkspaceDefinition;

  constructor(options: SiteWorkspaceProviderOptions) {
    this.options = options;
    this.buildPreview = buildPreviewFor(options.previewRequiresLogin);
    this.buildPreviewAction = buildPreviewActionOf(this.buildPreview);
    this.workspace = defineSiteWorkspace(this.buildPreviewAction);
  }

  /** The types whose entries a site shows: content, kept as text. */
  siteEntryTypes(): string[] {
    const { entityReads } = this.options;
    return entityReads.getEntityTypes().filter((type) => {
      const config = entityReads.getEntityTypeConfig(type);
      return config.classification !== "system" && !config.binaryStorage;
    });
  }

  /** Public entries, the latest of each site type, as changes are read from. */
  private async changeCandidates(): Promise<SiteEntryCandidate[]> {
    const { entityReads, displayTitle } = this.options;
    const lists = await Promise.all(
      this.siteEntryTypes().map((entityType) =>
        entityReads
          .listEntities({
            entityType,
            options: {
              limit: CHANGE_CANDIDATES_PER_TYPE,
              sortFields: [{ field: "updated", direction: "desc" }],
              filter: { visibility: "public" },
            },
          })
          // A type that cannot be read adds no changes; the page still shows.
          .catch((): BaseEntity[] => []),
      ),
    );
    return lists.flat().map((entity) => ({
      entityType: entity.entityType,
      id: entity.id,
      title: displayTitle(entity) ?? entity.id,
      created: entity.created,
      updated: entity.updated,
    }));
  }

  /** The preview is offered only to a caller who could open it. */
  async getSnapshot(
    caller: OperatorCaller | null,
  ): Promise<SiteWorkspaceSnapshot> {
    const {
      messaging,
      previewRequiresLogin,
      siteUrl,
      config,
      routeRegistry,
      statusService,
    } = this.options;
    const [
      metadata,
      status,
      previewPublication,
      productionPublication,
      candidates,
    ] = await Promise.all([
      resolveSiteMetadata(messaging, config.siteInfo),
      statusService.getSnapshot(),
      readSitePublicationStatus(config.previewOutputDir, "preview"),
      readSitePublicationStatus(config.productionOutputDir, "production"),
      this.changeCandidates(),
    ]);
    const previewUrl =
      !previewRequiresLogin || previewLoginAdmits(caller?.permission)
        ? this.options.previewUrl
        : undefined;
    return siteWorkspaceDataSchema.parse({
      site: {
        title: metadata.title,
        ...(previewUrl ? { previewUrl } : {}),
        ...(siteUrl ? { liveUrl: siteUrl } : {}),
      },
      automation: {
        autoRebuild: config.autoRebuild,
        debounceMs: config.rebuildDebounce,
        defaultEnvironment: config.previewOutputDir ? "preview" : "production",
      },
      environments: status.environments.map((environment) => ({
        ...environment,
        publication:
          environment.environment === "preview"
            ? previewPublication
            : productionPublication,
      })),
      recentBuilds: status.recentBuilds,
      routes: routeRegistry.list().map((route) => ({
        id: route.id,
        path: route.path,
        title: route.title,
      })),
      changes: siteChanges(
        candidates,
        productionPublication.state === "published"
          ? productionPublication.publishedAt
          : undefined,
        this.options.entityDisplay,
      ),
    });
  }

  async registerStudioWorkspace(): Promise<string | undefined> {
    const { studio } = this.options;
    if (!studio.isAvailable()) return undefined;
    const { workspace } = this;
    const registration = studio.source({
      definition: workspace,
      bind: (context) =>
        workspace.bind(context, {
          authorize: ({ caller, permissions }) =>
            caller?.permission === "admin" ||
            permissions.allows(siteInfoEntity, "update"),
          listEntityTypes: () => this.siteEntryTypes(),
          load: ({ caller }) => this.getSnapshot(caller),
          actions: [
            this.buildPreviewAction.bind(context, ({ permissions }) =>
              requestPreviewBuild(this.options.requestBuild, permissions),
            ),
            buildProductionAction.bind(context, () =>
              requestProductionBuild(this.options.requestBuild),
            ),
          ],
        }),
    });
    return studio.register(registration);
  }

  async unregisterStudioWorkspace(): Promise<void> {
    await this.options.studio.unregister(`site-builder:${this.workspace.id}`);
  }
}
