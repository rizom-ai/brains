import {
  stableJson,
  type BaseEntity,
  type ReadOnlyEntityService,
} from "@brains/entity-service";
import { isPlainRecord } from "@brains/utils/predicates";
import { z } from "@brains/utils/zod";
import { getArrayElement, unwrapField } from "@brains/utils/zod-introspect";
import { deriveConsoleSurfaces } from "../console-surfaces";
import { entityDisplayTitle } from "../entity/display-title";
import {
  classRuntimeStateOf,
  narrowIdentity,
  publicSkillsOf,
  sharedUploadsOf,
} from "../internal/first-party-runtime";
import { ownerSurfaces } from "../internal/owner-connection";
import { ownerSettingsFor } from "../internal/owner-setting";
import { firstPartyStudioOf } from "../operator/built-in-studio-workspace";
import type { ServicePluginContext } from "./context";
import { entityMirrorOf } from "./entity-mirror";
import { entitySharingOf } from "./entity-sharing";
import {
  withServiceRuntime,
  type ServiceRuntimeBinding,
} from "./service-runtime";
import {
  type ServiceAI,
  type ServiceConversations,
  type ServiceEntityMutations,
  type ServiceEntityReads,
  type ServiceEntityWrites,
  type ServiceGroupingReads,
} from "./service-runtime-namespaces";
import {
  type ServiceEntityShapes,
  type StoredBodyFields,
  type TemplateFields,
} from "./service-entity-shapes";

/** The adapter owns the package's lifetime, call scope and registrations. */
export type PackageBinding = Pick<
  ServiceRuntimeBinding,
  | "logger"
  | "pluginId"
  | "asPackage"
  | "onRelease"
  | "onReady"
  | "onRegistered"
  | "registering"
  | "initialSync"
  | "retries"
  | "toolCall"
>;

type RegistrationHooks = Pick<
  ServiceRuntimeBinding,
  | "groupings"
  | "workspaceRegistry"
  | "claim"
  | "runProjectionRule"
  | "dataSource"
  | "workspaceUrl"
  | "dashboardWidget"
> & {
  authAuthority(): ServiceRuntimeBinding["authAuthority"];
  accountSettings(): ServiceRuntimeBinding["accountSettings"];
};

/** Construct each slot's capabilities in registration order, without the shell. */
export function bindServiceSlot<TContext extends object>(
  slot: TContext,
  context: ServicePluginContext,
  owner: PackageBinding,
  hooks: RegistrationHooks,
): TContext {
  return withServiceRuntime(slot, {
    ...owner,
    ...brainFactsOf(context),
    ...identityBindingOf(context, hooks),
    entitySharing: () => {
      if (owner.pluginId !== "studio")
        throw new Error("Only Studio hosts record sharing");
      return entitySharingOf(context);
    },
    ...busBindingOf(context),
    ...recordsBindingOf(context, hooks),
    ...storesBindingOf(context),
    ...contentBindingOf(context, owner.pluginId, hooks.dataSource),
    ...workBindingOf(context, owner.onRelease),
    ...operatorBindingOf(context, hooks),
  });
}

/**
 * Who the brain is, whom it represents, and who may act: identity, the
 * auth backend, and the account settings and entity policy that follow.
 */
function identityBindingOf(
  context: ServicePluginContext,
  hooks: RegistrationHooks,
): Pick<
  ServiceRuntimeBinding,
  | "identity"
  | "publicSkills"
  | "profileKinds"
  | "auth"
  | "sealer"
  | "ownerSetting"
  | "authAuthority"
  | "assignableMembers"
  | "accountSettings"
  | "permissions"
> {
  return {
    identity: narrowIdentity(context.identity),
    publicSkills: publicSkillsOf(context.publicSkills),
    profileKinds: context.profileKinds,
    auth: () => context.auth.get(),
    sealer: (purpose) => context.sealing.forPurpose(purpose),
    ownerSetting: ownerSettingsFor(context.runtimeState, context.sealing),
    authAuthority: hooks.authAuthority(),
    assignableMembers: () => context.auth.listAssignableMembers(),
    accountSettings: hooks.accountSettings(),
    permissions: Object.freeze({
      assertEntityActionAllowed: (entityType, action, caller): void => {
        context.permissions.assertEntityActionAllowed(
          entityType,
          action,
          caller,
        );
      },
    }),
  };
}

/**
 * The brain's records: their shapes, reads and writes, the groupings over
 * them, the system types and projection rules the package owns, and what
 * other packages attach to or project from them.
 */
function recordsBindingOf(
  context: ServicePluginContext,
  hooks: RegistrationHooks,
): Pick<
  ServiceRuntimeBinding,
  | "entityShapes"
  | "entityReads"
  | "entityWrites"
  | "entityMutations"
  | "entityMirror"
  | "reportEntityService"
  | "groupings"
  | "groupingReads"
  | "claim"
  | "runProjectionRule"
  | "attachments"
  | "atprotoProjections"
> {
  return {
    entityShapes: entityShapesOf(context),
    entityReads: entityReadsOf(context),
    entityWrites: entityWritesOf(context),
    entityMutations: entityMutationsOf(context),
    entityMirror: entityMirrorOf(context),
    reportEntityService: readOnlyEntityServiceOf(context),
    groupings: hooks.groupings,
    groupingReads: Object.freeze({
      getGroupings: () => context.entities.getGroupings(),
      ensureGroupingsCurrent: () => context.entities.ensureGroupingsCurrent(),
      queryGroupingMembers: (request) =>
        context.entityService.queryGroupingMembers(request),
      queryGroupingCatalog: (request) =>
        context.entityService.queryGroupingCatalog(request),
    } satisfies ServiceGroupingReads),
    claim: hooks.claim,
    runProjectionRule: hooks.runProjectionRule,
    attachments: Object.freeze({
      resolve: (request) => context.attachments.resolve(request),
      hasProvider: (sourceEntityType: string, attachmentType: string) =>
        context.attachments.hasProvider(sourceEntityType, attachmentType),
    }),
    // The registry itself, read through its own get and its post overload.
    atprotoProjections: context.atprotoProjections,
  };
}

/**
 * What the package says and makes: view and site templates, prompts, its
 * agent instructions, content generation, the brain's AI, and the data
 * sources a build reads.
 */
function contentBindingOf(
  context: ServicePluginContext,
  pluginId: string,
  dataSource: ServiceRuntimeBinding["dataSource"],
): Pick<
  ServiceRuntimeBinding,
  | "views"
  | "resolveTemplate"
  | "layOutTemplate"
  | "templateText"
  | "templateFields"
  | "template"
  | "prompts"
  | "instructions"
  | "generateContent"
  | "ai"
  | "dataSource"
> {
  return {
    views: Object.freeze({
      get: (name: string) => context.views.get(name),
      list: () => context.views.list(),
    }),
    resolveTemplate: (templateName, options) =>
      context.templates.resolve(templateName, options),
    layOutTemplate: (templateName, content) =>
      context.templates.layOut(templateName, content),
    templateText: (templateName, content): string => {
      const text = context.templates.format(templateName, content);
      if (
        stableJson(context.templates.parse(templateName, text)) !==
        stableJson(content)
      )
        throw new Error(
          `Content of ${templateName} would not read back as it is`,
        );
      return text;
    },
    templateFields: (templateName): TemplateFields | undefined => {
      const schema = context.templates.textSchema(templateName);
      if (!(schema instanceof z.ZodObject)) return undefined;
      const read = (stored: string): Record<string, unknown> =>
        schema.parse(context.templates.parse(templateName, stored));
      return Object.freeze({
        schema,
        read,
        write: (content: Record<string, unknown>): string => {
          const filled = schema.parse(content);
          const written = context.templates.format(templateName, filled);
          // A default the text leaves out reads back as that default.
          if (stableJson(read(written)) !== stableJson(filled))
            throw new Error(
              `Content of ${templateName} would not read back as it is`,
            );
          return written;
        },
      });
    },
    template: (name, template, options = {}): void => {
      context.templates.register(
        { [name]: template },
        options.namespace ?? pluginId,
      );
    },
    prompts: Object.freeze({
      resolve: (target: string, fallback: string) =>
        context.prompts.resolve(target, fallback),
    }),
    instructions: (instructions: string): void => {
      context.registerInstructions(instructions);
    },
    generateContent: (request) => context.content.generate(request),
    ai: Object.freeze<ServiceAI>({
      generateObject: (prompt, schema, signal) =>
        context.ai.generateObject(prompt, schema, signal),
      // Through a template named in full, as the class generated.
      generate: (config, schema, signal) =>
        context.ai.generate(config, schema, signal),
      judge: (input) => context.judge(input),
      canDescribeImages: () => context.ai.canDescribeImages(),
    }),
    dataSource,
  };
}

/** Work the package queues, and the checks and evals the brain runs for it. */
function workBindingOf(
  context: ServicePluginContext,
  onRelease: PackageBinding["onRelease"],
): Pick<ServiceRuntimeBinding, "jobs" | "recurringCheck" | "evalHandler"> {
  return {
    jobs: Object.freeze({
      enqueue: context.jobs.enqueue,
      getStatus: (jobId: string) => context.jobs.getStatus(jobId),
      getRecentJobs: (types?: string[], limit?: number) =>
        context.jobs.getRecentJobs(types, limit),
      getActiveJobs: (types?: string[]) => context.jobs.getActiveJobs(types),
      enqueueBatch: context.jobs.enqueueBatch,
      getBatchStatus: (batchId: string) => context.jobs.getBatchStatus(batchId),
    }),
    recurringCheck: (check): void => {
      // In every process, taken off when the package shuts down, as every
      // runtime registration is.
      onRelease(context.recurringChecks.register(check));
    },
    evalHandler: (handlerId, handler): void => {
      context.eval.registerHandler(handlerId, handler);
    },
  };
}

/**
 * Where operators meet the package: Studio and its workspaces, Dashboard
 * widgets and reports, the Inbox, web routes and console surfaces, and
 * the endpoints, interactions and health checks the brain advertises.
 */
function operatorBindingOf(
  context: ServicePluginContext,
  hooks: RegistrationHooks,
): Pick<
  ServiceRuntimeBinding,
  | "studio"
  | "workspaceRegistry"
  | "workspaceUrl"
  | "dashboardWidget"
  | "analyticsReport"
  | "inbox"
  | "inboxSource"
  | "inboxFollowUps"
  | "inboxFollowUpKind"
  | "routeByRole"
  | "ownerSurfaces"
  | "consoleSurfaces"
  | "endpoint"
  | "interaction"
  | "operationalHealth"
> {
  return {
    studio: firstPartyStudioOf(context),
    workspaceRegistry: hooks.workspaceRegistry,
    workspaceUrl: hooks.workspaceUrl,
    dashboardWidget: hooks.dashboardWidget,
    analyticsReport: (report): void => {
      context.analytics.register(report);
    },
    inbox: Object.freeze({
      listSources: () => context.inbox.listSources(),
      getSource: (sourceId: string) => context.inbox.getSource(sourceId),
    }),
    inboxSource: (source): void => {
      context.inbox.registerSource(source);
    },
    inboxFollowUps: Object.freeze({
      resolve: (input: Parameters<typeof context.inboxFollowUps.resolve>[0]) =>
        context.inboxFollowUps.resolve(input),
    }),
    inboxFollowUpKind: (kind): void => {
      context.inboxFollowUps.registerKind(kind);
    },
    routeByRole: (role) => context.webRoutes.findByRole(role),
    ownerSurfaces: () => ownerSurfaces(context.webRoutes.getRoutes()),
    consoleSurfaces: (options) =>
      deriveConsoleSurfaces(context.webRoutes.getRoutes(), options),
    endpoint: (endpoint): void => {
      context.endpoints.register(endpoint);
    },
    interaction: (interaction): void => {
      context.interactions.register(interaction);
    },
    operationalHealth: context.operationalHealth,
  };
}

/** The entity service's reads, each bound on its own so no write rides along. */
function entityReadsOf(context: ServicePluginContext): ServiceEntityReads {
  const { entityService } = context;
  return Object.freeze({
    getEntityTypes: () => entityService.getEntityTypes(),
    hasEntityType: (entityType) => entityService.hasEntityType(entityType),
    countEntities: (request) => entityService.countEntities(request),
    getEntityCounts: (scope) => entityService.getEntityCounts(scope),
    listEntities: (request) => entityService.listEntities(request),
    getEntity: (request) => entityService.getEntity(request),
    getEntityRaw: (request) => entityService.getEntityRaw(request),
    search: (request) => entityService.search(request),
    embedSearchQuery: (query) => entityService.embedSearchQuery(query),
    searchWithDistances: (request) =>
      entityService.searchWithDistances(request),
    nearestToEntity: (request) => entityService.nearestToEntity(request),
    projectSemanticSpace: (request) =>
      entityService.projectSemanticSpace(request),
    queryEntityHierarchy: (request) =>
      entityService.queryEntityHierarchy(request),
    getEntityTypeConfig: (type) => entityService.getEntityTypeConfig(type),
    getEntityReadForm: (type) => entityService.getEntityReadForm(type),
    fileExtension: (type) => entityService.fileExtension(type),
    deserializeEntity: (markdown, entityType) =>
      entityService.deserializeEntity(markdown, entityType),
    // A reference is not access: a service serves bytes only for a record
    // it read at the caller's scope.
    openAsset: (ref) => entityService.openAsset(ref),
    readAsset: (ref) => entityService.readAsset(ref),
    statAsset: (ref) => entityService.statAsset(ref),
    fileTextOf: (entity) => entityService.fileTextOf(entity),
  } satisfies ServiceEntityReads);
}

/** The conditional and once-only writes a class made, each bound on its own. */
function entityMutationsOf(
  context: ServicePluginContext,
): ServiceEntityMutations {
  const { entityService } = context;
  return Object.freeze({
    getEntityWriteSnapshot: (request) =>
      entityService.getEntityWriteSnapshot(request),
    getEntityMutationReceipt: (key) =>
      entityService.getEntityMutationReceipt(key),
    applyEntityMutationOnce: (request) =>
      entityService.applyEntityMutationOnce(request),
    foldEntity: (request) => entityService.foldEntity(request),
    releaseProjectionOwnership: (request) =>
      entityService.releaseProjectionOwnership(request),
    purgeEntityType: (entityType) => entityService.purgeEntityType(entityType),
    restateEntity: (request) => entityService.restateEntity(request),
  } satisfies ServiceEntityMutations);
}

/** The read-only projection of the entity service, each read bound on its own. */
function readOnlyEntityServiceOf(
  context: ServicePluginContext,
): ReadOnlyEntityService {
  const { entityService } = context;
  return Object.freeze({
    getEntity: entityService.getEntity.bind(entityService),
    getEntityRaw: entityService.getEntityRaw.bind(entityService),
    listEntities: entityService.listEntities.bind(entityService),
    search: entityService.search.bind(entityService),
    searchWithDistances: entityService.searchWithDistances.bind(entityService),
    getEntityTypes: entityService.getEntityTypes.bind(entityService),
    hasEntityType: entityService.hasEntityType.bind(entityService),
    countEntities: entityService.countEntities.bind(entityService),
    getEntityCounts: entityService.getEntityCounts.bind(entityService),
    getEntityTypeConfig: entityService.getEntityTypeConfig.bind(entityService),
    // Bytes only through a record read first, as EntityReader.readBytes does.
    readAsset: entityService.readAsset.bind(entityService),
  } satisfies ReadOnlyEntityService);
}

/** The entity service's writes a class made, each bound on its own. */
function entityWritesOf(context: ServicePluginContext): ServiceEntityWrites {
  const { entityService } = context;
  return Object.freeze({
    createEntity: (request) => entityService.createEntity(request),
    updateEntity: (request) => entityService.updateEntity(request),
    upsertEntity: (request) => entityService.upsertEntity(request),
    deleteEntity: (request) => entityService.deleteEntity(request),
    renameEntity: (request) => entityService.renameEntity(request),
    stageAsset: (source, options) => entityService.stageAsset(source, options),
    discardStagedAsset: (asset) => entityService.discardStagedAsset(asset),
  } satisfies ServiceEntityWrites);
}

/**
 * What the brain is configured with and where it runs, as plain values and
 * reads: nothing here registers or writes.
 */
function brainFactsOf(
  context: ServicePluginContext,
): Pick<
  ServiceRuntimeBinding,
  | "dataDir"
  | "domain"
  | "servesHttp"
  | "executionOnly"
  | "themeCSS"
  | "spaces"
  | "siteUrl"
  | "previewUrl"
  | "localSiteUrl"
  | "preferLocalUrls"
  | "entityDisplay"
  | "gitBroker"
  | "hasPlugin"
  | "readiness"
  | "capacity"
> {
  return {
    dataDir: context.dataDir,
    domain: context.domain,
    servesHttp: context.servesHttp,
    executionOnly: context.executionOnly,
    themeCSS: context.themeCSS,
    spaces: context.spaces,
    siteUrl: context.siteUrl,
    previewUrl: context.previewUrl,
    localSiteUrl: context.localSiteUrl,
    preferLocalUrls: context.preferLocalUrls,
    entityDisplay: context.entityDisplay,
    gitBroker: Object.freeze({
      socket: context.gitBrokerSocket,
      checkout: context.gitBrokerCheckout,
    }),
    hasPlugin: (pluginId: string) => context.plugins.has(pluginId),
    readiness: () => context.readiness(),
    capacity: () => context.capacity(),
  };
}

/** The plugin's bus, and the channels other packages deliver through. */
function busBindingOf(
  context: ServicePluginContext,
): Pick<
  ServiceRuntimeBinding,
  "messaging" | "deliveryProvider" | "channelDescriptors" | "channelDescriptor"
> {
  return {
    messaging: context.messaging,
    deliveryProvider: (channelType) =>
      context.channels.getDeliveryProvider(channelType),
    channelDescriptors: () => context.channels.listDescriptors(),
    channelDescriptor: (channelType) =>
      context.channels.getDescriptor(channelType),
  };
}

/**
 * The stores beside the records: conversations, the runtime state a class
 * kept, and the shared upload store and what promotes a file from it.
 */
function storesBindingOf(
  context: ServicePluginContext,
): Pick<
  ServiceRuntimeBinding,
  "conversations" | "classRuntimeState" | "sharedUploads" | "uploadSaveHandler"
> {
  return {
    conversations: Object.freeze({
      get: (conversationId) => context.conversations.get(conversationId),
      list: (options) => context.conversations.list(options),
      getMessages: (conversationId, options) =>
        context.conversations.getMessages(conversationId, options),
      countMessages: (conversationId) =>
        context.conversations.countMessages(conversationId),
    } satisfies ServiceConversations),
    classRuntimeState: classRuntimeStateOf(context.runtimeState),
    sharedUploads: sharedUploadsOf(context.uploads),
    uploadSaveHandler: (mediaType: string) =>
      context.entities.getUploadSaveHandler(mediaType),
  };
}

/**
 * The body fields a type presents beside its header, read and written
 * through its own adapter: a document is read into its metadata, and the
 * metadata with the new values is written back as the type writes it; or,
 * for a type whose metadata does not hold them, as its adapter states.
 */
function storedBodyFieldsOf(
  context: ServicePluginContext,
  type: string,
): StoredBodyFields | undefined {
  const adapter = context.entities.getAdapter(type);
  const schema = adapter?.bodyFieldsSchema;
  if (!adapter || !schema) return undefined;
  // A type whose metadata does not hold them reads and writes them itself.
  if (adapter.documentBodyFields)
    return Object.freeze({ schema, ...adapter.documentBodyFields });
  const keys = Object.keys(schema.shape);
  const metadataOf = (document: string): Record<string, unknown> => {
    const metadata = adapter.fromMarkdown(document).metadata;
    return isPlainRecord(metadata) ? metadata : {};
  };
  return Object.freeze({
    schema,
    read: (document: string) => {
      const metadata = metadataOf(document);
      return Object.fromEntries(
        keys.flatMap((key) =>
          metadata[key] === undefined ? [] : [[key, metadata[key]]],
        ),
      );
    },
    write: (document: string, values: Record<string, unknown>) => {
      const read = adapter.fromMarkdown(document);
      const metadata = { ...metadataOf(document) };
      for (const key of keys) {
        if (values[key] === undefined) delete metadata[key];
        else metadata[key] = values[key];
      }
      return adapter.toMarkdown({
        id: type,
        entityType: type,
        contentHash: "",
        visibility: "public",
        created: "",
        updated: "",
        ...read,
        content: read.content ?? "",
        metadata,
      });
    },
  });
}

/** What every registered entity type looks like, read through the plugin's context. */
function entityShapesOf(context: ServicePluginContext): ServiceEntityShapes {
  return Object.freeze({
    types: () => context.entityService.getEntityTypes(),
    frontmatterSchema: (type: string) =>
      context.entities.getEffectiveFrontmatterSchema(type),
    isSingleton: (type: string) =>
      context.entities.getAdapter(type)?.isSingleton === true,
    bodyTemplate: (type: string) =>
      context.entities.getAdapter(type)?.getBodyTemplate() ?? "",
    fileExtension: (type: string) =>
      context.entityService.hasEntityType(type)
        ? context.entityService.fileExtension(type)
        : ".md",
    hasBody: (type: string) =>
      context.entities.getAdapter(type)?.hasBody !== false,
    hasCoverImage: (type: string) =>
      context.entities.getAdapter(type)?.supportsCoverImage === true,
    declaresNameList: (type: string, field: string) => {
      const declared =
        context.entities.getAdapter(type)?.frontmatterSchema?.shape[field];
      if (declared === undefined) return false;
      const element = getArrayElement(unwrapField(declared).inner);
      return unwrapField(element).inner instanceof z.ZodString;
    },
    metadataFromFrontmatter: (type: string) =>
      context.entities.getAdapter(type)?.metadataFromFrontmatter === true,
    bodyFields: (type: string) => storedBodyFieldsOf(context, type),
    folderTitles: (type: string) => {
      const adapter = context.entities.getAdapter(type);
      return adapter?.getFolderTitles?.bind(adapter);
    },
    isGroupingContributor: (type: string) =>
      context.entities.isGroupingContributor(type),
    displayTitle: (entity: BaseEntity) =>
      entityDisplayTitle(context.entities, entity),
  });
}
