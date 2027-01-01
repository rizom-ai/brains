import { isGroupingContributor } from "@brains/sdk/internal/entity-runtime";
import type {
  IRuntimeStateStore,
  ServiceAI,
  ServiceClassMessaging,
  ServiceEntityReads,
  ServiceEntityShapes,
  ServiceEntityWrites,
  ServiceGroupings,
  ServiceIdentity,
  ServicePermissions,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";

/**
 * The brain's records as Studio reads and writes them, as its class did
 * through `context.entityService`: the reads, the writes, and the
 * grouping queries Studio owns.
 */
export interface StudioEntityService
  extends
    Pick<
      ServiceEntityReads,
      | "getEntityTypes"
      | "search"
      | "getEntityTypeConfig"
      | "getEntity"
      | "getEntityRaw"
      | "listEntities"
      | "countEntities"
      | "getEntityCounts"
      | "queryEntityHierarchy"
      | "deserializeEntity"
      | "openAsset"
      | "statAsset"
      | "fileTextOf"
    >,
    Pick<ServiceEntityWrites, "createEntity" | "updateEntity" | "deleteEntity">,
    Pick<
      ServiceGroupings,
      | "ensureGroupingsReady"
      | "queryGroupingUsage"
      | "queryGroupingMembers"
      | "queryGroupingCatalog"
    > {}

/**
 * The registered types as Studio renders them, as its class read them
 * through `context.entities`: each type's frontmatter with every
 * extension, whether it takes part in a declared grouping, the handler an
 * upload is promoted through, and the groupings kept current.
 */
export interface StudioEntities extends Pick<
  ServiceGroupings,
  "ensureGroupingsCurrent"
> {
  getEffectiveFrontmatterSchema: ServiceEntityShapes["frontmatterSchema"];
  isGroupingContributor: ServiceEntityShapes["isGroupingContributor"];
  getUploadSaveHandler: ServiceRuntime["uploadSaveHandler"];
}

/** Studio-only provenance, never part of the published article. */
export interface PostOrigin {
  postCreated: string;
  noteCreated: string;
  noteId: string;
  noteHash: string;
}
type PostOrigins = Pick<IRuntimeStateStore<PostOrigin>, "get" | "set">;

export type ArtifactReview = NonNullable<
  Awaited<ReturnType<ServiceRuntime["reviewArtifact"]>>
>;

/**
 * What Studio's editor, workspaces and jump destinations read, write and
 * ask through, as its class did through its context, built from its
 * service runtime.
 */
export interface StudioContext {
  readonly postOrigins?: PostOrigins | undefined;
  readonly entityService: StudioEntityService;
  readonly entities: StudioEntities;
  /** How each type's records are shaped, as the class read its adapter. */
  readonly shapes: Pick<
    ServiceEntityShapes,
    | "isSingleton"
    | "hasBody"
    | "hasCoverImage"
    | "declaresNameList"
    | "metadataFromFrontmatter"
    | "bodyFields"
    | "bodyTemplate"
    | "folderTitles"
    | "displayTitle"
  >;
  readonly permissions: ServicePermissions;
  readonly ai: Pick<ServiceAI, "generateObject">;
  readonly messaging: Pick<ServiceClassMessaging, "request" | "gather">;
  readonly identity: Pick<ServiceIdentity, "getProfile" | "getAppInfo">;
  readonly inbox: ServiceRuntime["inbox"];
  readonly entityDisplay: ServiceRuntime["entityDisplay"];
  readonly readiness: ServiceRuntime["readiness"];
  readonly capacity: ServiceRuntime["capacity"];
  readonly reviewArtifact: ServiceRuntime["reviewArtifact"];
  readonly readableEntries: ServiceRuntime["readableEntries"];
  readonly getEntityWriteSnapshot: ServiceRuntime["entityMutations"]["getEntityWriteSnapshot"];
  readonly recentRefinements: () => ReturnType<
    ServiceRuntime["jobs"]["getRecentJobs"]
  >;
  readonly channelDescriptors: ServiceRuntime["channelDescriptors"];
  readonly routeByRole: ServiceRuntime["routeByRole"];
  readonly ownerSurfaces: ServiceRuntime["ownerSurfaces"];
  readonly sharedUploads: ServiceRuntime["sharedUploads"];
  readonly auth: ServiceRuntime["auth"];
  readonly entitySharing: ServiceRuntime["entitySharing"];
  readonly assignableMembers: ServiceRuntime["assignableMembers"];
  readonly hasPlugin: ServiceRuntime["hasPlugin"];
  /** A template's content as fields, for a site text's section. */
  readonly templateFields: ServiceRuntime["templateFields"];
  readonly layOutTemplate: ServiceRuntime["layOutTemplate"];
  /** This brain's public address, where it has one. */
  readonly siteUrl?: string | undefined;
}

/** Studio's context, from its service runtime. */
export function studioContextOf(
  runtime: ServiceRuntime,
  postOrigins?: PostOrigins,
): StudioContext {
  const { entityReads, entityWrites, entityShapes } = runtime;
  const groupings = runtime.groupings();
  return Object.freeze({
    postOrigins,
    entityService: Object.freeze({
      getEntityTypes: () => entityReads.getEntityTypes(),
      // The palette finds entries at the caller's scope.
      search: (request) => entityReads.search(request),
      getEntityTypeConfig: (type) => entityReads.getEntityTypeConfig(type),
      getEntity: (request) => entityReads.getEntity(request),
      getEntityRaw: (request) => entityReads.getEntityRaw(request),
      listEntities: (request) => entityReads.listEntities(request),
      countEntities: (request) => entityReads.countEntities(request),
      getEntityCounts: (scope) => entityReads.getEntityCounts(scope),
      queryEntityHierarchy: (request) =>
        entityReads.queryEntityHierarchy(request),
      deserializeEntity: (markdown, type) =>
        entityReads.deserializeEntity(markdown, type),
      // Previews stream the bytes of an image read at the caller's scope.
      openAsset: (ref) => entityReads.openAsset(ref),
      statAsset: (ref) => entityReads.statAsset(ref),
      // The details panel says how far a document read at its scope was read.
      fileTextOf: (entity) => entityReads.fileTextOf(entity),
      createEntity: (request) => entityWrites.createEntity(request),
      updateEntity: (request) => entityWrites.updateEntity(request),
      deleteEntity: (request) => entityWrites.deleteEntity(request),
      ensureGroupingsReady: () => groupings.ensureGroupingsReady(),
      queryGroupingUsage: (request) => groupings.queryGroupingUsage(request),
      queryGroupingMembers: (request) =>
        groupings.queryGroupingMembers(request),
      queryGroupingCatalog: (request) =>
        groupings.queryGroupingCatalog(request),
    } satisfies StudioEntityService),
    entities: Object.freeze({
      getEffectiveFrontmatterSchema: (type) =>
        entityShapes.frontmatterSchema(type),
      isGroupingContributor: (type) => entityShapes.isGroupingContributor(type),
      getUploadSaveHandler: (mediaType) => runtime.uploadSaveHandler(mediaType),
      ensureGroupingsCurrent: () => groupings.ensureGroupingsCurrent(),
    } satisfies StudioEntities),
    shapes: entityShapes,
    permissions: runtime.permissions,
    ai: runtime.ai,
    messaging: runtime.messaging,
    identity: runtime.identity,
    inbox: runtime.inbox,
    entityDisplay: runtime.entityDisplay,
    readiness: () => runtime.readiness(),
    capacity: () => runtime.capacity(),
    reviewArtifact: (request) => runtime.reviewArtifact(request),
    readableEntries: (request) => runtime.readableEntries(request),
    getEntityWriteSnapshot: (request) =>
      runtime.entityMutations.getEntityWriteSnapshot(request),
    recentRefinements: () =>
      runtime.jobs.getRecentJobs(["refined-note:generation"], 100),
    channelDescriptors: () => runtime.channelDescriptors(),
    routeByRole: (role) => runtime.routeByRole(role),
    ownerSurfaces: () => runtime.ownerSurfaces(),
    sharedUploads: (options) => runtime.sharedUploads(options),
    auth: () => runtime.auth(),
    entitySharing: () => runtime.entitySharing(),
    assignableMembers: () => runtime.assignableMembers(),
    hasPlugin: (pluginId) => runtime.hasPlugin(pluginId),
    templateFields: (templateName) => runtime.templateFields(templateName),
    layOutTemplate: (templateName, content) =>
      runtime.layOutTemplate(templateName, content),
    siteUrl: runtime.preferLocalUrls
      ? (runtime.localSiteUrl ?? runtime.siteUrl)
      : runtime.siteUrl,
  } satisfies StudioContext);
}

/**
 * Whether a type may take part in a grouping, by the shell's eligibility
 * rule: it has frontmatter, keeps more than one record, and is neither a
 * system type nor a stored asset. The source enforcement and the editor's
 * type choices share it.
 */
export function isGroupingContributorType(
  context: Pick<StudioContext, "entityService" | "entities" | "shapes">,
  type: string,
): boolean {
  const frontmatterSchema =
    context.entities.getEffectiveFrontmatterSchema(type);
  return isGroupingContributor(
    {
      ...(frontmatterSchema && { frontmatterSchema }),
      isSingleton: context.shapes.isSingleton(type),
    },
    context.entityService.getEntityTypeConfig(type),
  );
}
