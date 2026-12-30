import { createMockEntityService } from "@brains/entity-service/test";
/* eslint-disable @typescript-eslint/explicit-function-return-type --
 * The two behaviour objects below carry no annotation on purpose: several of
 * their members stand in for generic ones, and a concrete return can never
 * satisfy a signature whose type parameter the caller chooses. Without an
 * annotation the rule stops exempting them as typed function expressions.
 *
 * Their shapes are still checked — Object.assign folds each into a value
 * annotated with the real service type — so per-member return types would add
 * noise without adding safety. Before this file dropped its assertions the
 * same functions were exempt for the same reason, just implicitly.
 */
import type { SystemServices } from "../../src/system/types";
import { createEnqueueJobFn } from "@brains/job-queue";
import { createSilentLogger } from "@brains/test-utils";
import {
  EntityRegistry,
  getVisibleContentVisibilities,
  parseMarkdownWithFrontmatter,
  editableFieldsOf,
  type BaseEntity,
  type EntityContentForm,
  type EntityJobOptions,
  type EntitySearchRequest,
  type ListEntitiesRequest,
  type ListOptions,
} from "@brains/entity-service";
import {
  StudioWorkspaceRegistry,
  type AttachmentProvider,
  type AttachmentResolveRequest,
} from "@brains/plugins";
import type { PublishMediaData } from "@brains/contracts";
import { markdownBody } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import { PermissionService } from "@brains/templates";

type SeedEntity = Omit<BaseEntity, "visibility"> & {
  visibility?: BaseEntity["visibility"];
};

interface Parser<T> {
  parse(input: unknown): T;
}

import { createAnalyticsRegistry } from "../../src/system/analytics";
import { DEFAULT_SEARCH_BUDGET } from "../../src/system/search-excerpt";

/**
 * Create mock SystemServices for testing system tools.
 * Stateful: entity store tracks creates/updates/deletes.
 */
/**
 * `conversationService` merges per member rather than replacing the whole
 * service: a test that stubs `getMessages` used to have to assert the gap away,
 * and then had no working implementation of anything else on it.
 */
/** A post's frontmatter, as the blog plugin declares it. */
export const postFrontmatter: z.ZodObject = z.object({
  title: z.string(),
  slug: z.string().optional(),
  status: z.enum(["draft", "queued", "published"]),
  publishedAt: z.string().optional(),
  excerpt: z.string().optional(),
  author: z.string().optional(),
  coverImageId: z.string().optional(),
  ogImageId: z.string().optional(),
  series: z.array(z.string()).max(1).optional(),
  canonicalUrl: z.string().optional(),
});

export function createMockSystemServices(
  overrides: Partial<Omit<SystemServices, "conversationService">> & {
    conversationService?: Partial<SystemServices["conversationService"]>;
  } = {},
): SystemServices & {
  /** Access the in-memory entity store */
  getEntities: () => Map<string, BaseEntity>;
  /** Seed entities for testing */
  addEntities: (entities: SeedEntity[]) => void;
  /** Register entity types without seeding entities (mirrors plugin registration) */
  /**
   * Register entity types without seeding entities (mirrors plugin
   * registration), each with the frontmatter its adapter declares when given.
   */
  registerEntityTypes: (
    types: string[],
    frontmatter?: Record<string, z.ZodObject>,
  ) => void;
  /** Get the last job enqueued via jobs.enqueue */
  getLastEnqueuedJob: () => { type: string; data: unknown } | undefined;
  /** The binary content mode of every raw read, in order */
  /** Get the last direct create request */
  getLastCreateRequest: () => unknown;
  /** Get the last update request */
  getLastUpdateRequest: () =>
    { entity: BaseEntity; options?: EntityJobOptions | undefined } | undefined;
  /** Get the last direct markdown create call */
  getLastMarkdownCreate: () =>
    { entityType: string; id: string; markdown: string } | undefined;
} {
  const entities = new Map<string, BaseEntity>();
  // Types that have seeded entity data. Drives data-presence behavior such as
  // getEffectiveFrontmatterSchema (a type only has a frontmatter schema once
  // it actually carries structured data in these tests).
  const entityTypes = new Set<string>();
  // Types a plugin has registered. Drives registration semantics
  // (hasEntityType / getEntityTypes), independent of whether data exists.
  // Seeding data implies registration, but registration can exist without data.
  const registeredTypes = new Set<string>();

  const addEntities = (ents: SeedEntity[]): void => {
    for (const e of ents) {
      const entity: BaseEntity = { ...e, visibility: e.visibility ?? "public" };
      entities.set(entity.id, entity);
      entityTypes.add(entity.entityType);
      registeredTypes.add(entity.entityType);
    }
  };

  // Frontmatter a test declares for a registered type, as its adapter would.
  const declaredFrontmatter = new Map<string, z.ZodObject>();
  const registerEntityTypes = (
    types: string[],
    frontmatter: Record<string, z.ZodObject> = {},
  ): void => {
    for (const type of types) {
      registeredTypes.add(type);
      const schema = frontmatter[type];
      if (schema) declaredFrontmatter.set(type, schema);
    }
  };

  const createInterceptors = new Map<
    string,
    (...args: unknown[]) => Promise<unknown>
  >();
  const generationEnqueuers = new Map<
    string,
    (data: Record<string, unknown>, toolContext: unknown) => Promise<string>
  >();
  const uploadSaveHandlers: Array<{
    entityType: string;
    mediaTypes: string[];
    handler: (...args: unknown[]) => Promise<unknown>;
  }> = [];

  const defaultFrontmatterSchema = z.object({
    title: z.string().optional(),
    status: z.string().optional(),
  });

  const editableFields = (type: string): z.ZodObject | undefined => {
    const schema =
      declaredFrontmatter.get(type) ??
      (entityTypes.has(type) ? defaultFrontmatterSchema : undefined);
    return schema && editableFieldsOf(schema);
  };

  const parseFrontMatter = <T>(markdown: string, schema: Parser<T>): T =>
    parseMarkdownWithFrontmatter(markdown, schema).metadata;

  const buildStub = (input: {
    id: string;
    title: string;
  }): { content: string; metadata: Record<string, unknown> } => ({
    content: `---\ntitle: ${input.title}\nstatus: generating\n---\n`,
    metadata: { title: input.title, status: "generating" },
  });

  // Unannotated for the same reason as the entity service behaviour below:
  // getAdapter stands in for a generic member.
  const entityRegistryBehaviour = {
    getAdapter: (
      type: string,
    ): {
      purpose: string;
      supportsCoverImage: boolean;
      hasBody: boolean;
      isSingleton: boolean;
      fromMarkdown: (markdown: string) => unknown;
      parseFrontMatter: <T>(markdown: string, schema: Parser<T>) => T;
      buildStub: (input: { id: string; title: string }) => {
        content: string;
        metadata: Record<string, unknown>;
      };
    } => {
      const coverImageEntityTypes = new Set([
        "deck",
        "post",
        "project",
        "series",
        "social-post",
      ]);
      const singletonEntityTypes = new Set([
        "anchor-profile",
        "brain-character",
        "site-info",
      ]);

      if (type === "link") {
        return {
          purpose: "Test entity for unit tests.",
          supportsCoverImage: false,
          hasBody: true,
          isSingleton: false,
          parseFrontMatter,
          buildStub,
          fromMarkdown: (markdown: string): unknown => {
            const match = markdown.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
            if (!match) {
              throw new Error("Invalid link markdown");
            }

            const frontmatter = match[1] ?? "";
            const title = frontmatter.match(/^title:\s*(.+)$/m)?.[1]?.trim();
            const status = frontmatter.match(/^status:\s*(.+)$/m)?.[1]?.trim();
            const url = frontmatter.match(/^url:\s*(.+)$/m)?.[1]?.trim();
            const domain = frontmatter.match(/^domain:\s*(.+)$/m)?.[1]?.trim();
            const capturedAt = frontmatter
              .match(/^capturedAt:\s*(.+)$/m)?.[1]
              ?.trim();
            const sourceRef = frontmatter
              .match(/^\s+ref:\s*(.+)$/m)?.[1]
              ?.trim();
            const sourceLabel = frontmatter
              .match(/^\s+label:\s*(.+)$/m)?.[1]
              ?.trim();

            if (
              !title ||
              !status ||
              !url ||
              !domain ||
              !capturedAt ||
              !sourceRef ||
              !sourceLabel
            ) {
              throw new Error("Incomplete link frontmatter");
            }

            return {
              content: markdown,
              entityType: "link",
              metadata: {
                title: title.replace(/^['"]|['"]$/g, ""),
                status: status.replace(/^['"]|['"]$/g, ""),
              },
            };
          },
        };
      }

      return {
        purpose: "Test entity for unit tests.",
        supportsCoverImage: coverImageEntityTypes.has(type),
        hasBody: true,
        isSingleton: singletonEntityTypes.has(type),
        parseFrontMatter,
        buildStub,
        fromMarkdown: (): unknown => ({}),
      };
    },
    hasEntityType: (type: string) => registeredTypes.has(type),
    getAllEntityTypes: () => Array.from(registeredTypes),
    getEntityTypeConfig: (
      type: string,
    ): ReturnType<SystemServices["entityRegistry"]["getEntityTypeConfig"]> => {
      if (type === "image" || type === "document")
        return { binaryStorage: "data-url" };
      if (type === "note") return { markdownImport: true };
      if (type === "post")
        return { defaultSort: [{ field: "publishedAt", direction: "desc" }] };
      if (type === "social-post")
        return {
          publish: { publishStatuses: ["queued", "published", "failed"] },
        };
      return {};
    },
    getEffectiveFrontmatterSchema: (type: string) =>
      declaredFrontmatter.get(type) ??
      (entityTypes.has(type) ? defaultFrontmatterSchema : undefined),
    getEditableFieldsSchema: editableFields,
    // The mock declares no groupings: they are always current.
    ensureGroupingsCurrent: async (): Promise<void> => {},
    // The mock's types take no fields on create alone.
    getCreateFieldsSchema: editableFields,
    registerCreateInterceptor: (
      type: string,
      interceptor: (...args: unknown[]) => Promise<unknown>,
    ) => {
      createInterceptors.set(type, interceptor);
    },
    getCreateInterceptor: (type: string) => createInterceptors.get(type),
    registerGenerationEnqueuer: (
      type: string,
      enqueuer: (
        data: Record<string, unknown>,
        toolContext: unknown,
      ) => Promise<string>,
    ) => {
      generationEnqueuers.set(type, enqueuer);
    },
    getGenerationEnqueuer: (type: string) => generationEnqueuers.get(type),
    registerUploadSaveHandler: (registration: {
      entityType: string;
      mediaTypes: string[];
      handler: (...args: unknown[]) => Promise<unknown>;
    }) => {
      // Like the registry, a type's new registration replaces its earlier one.
      const kept = uploadSaveHandlers.filter(
        (existing) => existing.entityType !== registration.entityType,
      );
      uploadSaveHandlers.splice(
        0,
        uploadSaveHandlers.length,
        ...kept,
        registration,
      );
    },
    getUploadSaveHandler: (mediaType: string) =>
      uploadSaveHandlers.find((registration) =>
        registration.mediaTypes.some((pattern) =>
          pattern.endsWith("/*")
            ? mediaType.startsWith(pattern.slice(0, -1))
            : mediaType === pattern,
        ),
      ),
  };

  /** The behaviour above, over a real registry, as with the entity service. */
  const entityRegistry: SystemServices["entityRegistry"] = Object.assign(
    EntityRegistry.createFresh(createSilentLogger()),
    entityRegistryBehaviour,
  );

  const markdownCreates: Array<{
    entityType: string;
    id: string;
    markdown: string;
    visibility?: BaseEntity["visibility"];
  }> = [];
  let lastCreateRequest: unknown;
  // Typed by what updateEntity is actually handed, so callers read the
  // recorded request without asserting a shape onto it.
  let lastUpdateRequest:
    { entity: BaseEntity; options?: EntityJobOptions | undefined } | undefined;

  // The in-memory behaviour these tests drive. Left unannotated: several of
  // these members stand in for generic ones, and a concrete return can never
  // satisfy a signature whose type parameter the caller chooses.
  // The default lifecycle a published-only read keeps: published, active,
  // or no status at all.
  const isPublished = (entity: BaseEntity): boolean => {
    const status = entity.metadata["status"];
    return (
      status === undefined || status === "published" || status === "active"
    );
  };

  const readEntity = async (request: {
    entityType: string;
    id: string;
    visibilityScope?: BaseEntity["visibility"];
    publishedOnly?: boolean;
  }): Promise<SeedEntity | null> => {
    const entity = entities.get(request.id);
    if (entity?.entityType !== request.entityType) return null;
    if (request.publishedOnly && !isPublished(entity)) return null;
    const scope = request.visibilityScope ?? "public";
    const allowed = new Set(getVisibleContentVisibilities(scope));
    return allowed.has(entity.visibility) ? entity : null;
  };

  const entityServiceBehaviour = {
    // As the entity service decides it: by the registered adapter, read at
    // each call so a test that swaps an adapter is answered by it.
    getEntityReadForm: (type: string): EntityContentForm => {
      const adapter = entityRegistry.getAdapter(type);
      return adapter.metadataFromFrontmatter === true &&
        adapter.contentIsDocument !== true
        ? "body"
        : "document";
    },
    search: async (request: EntitySearchRequest) => {
      const scope = request.options?.visibilityScope;
      const allowed = scope
        ? new Set(getVisibleContentVisibilities(scope))
        : null;
      const typeFilter = request.options?.types;
      return Array.from(entities.values())
        .filter((e) => {
          if (typeFilter?.length && !typeFilter.includes(e.entityType))
            return false;
          if (allowed && !allowed.has(e.visibility)) return false;
          return true;
        })
        .map((entity) => ({
          entity,
          score:
            typeof entity.metadata["searchScore"] === "number"
              ? entity.metadata["searchScore"]
              : 1,
          excerpt: entity.content,
        }))
        .filter((result) => {
          const minScore = request.options?.minScore;
          return minScore === undefined || result.score >= minScore;
        });
    },
    getEntity: readEntity,
    // The double holds stored content only, so a raw read is the same read.
    getEntityRaw: async (request: Parameters<typeof readEntity>[0]) => {
      return readEntity(request);
    },
    listEntities: async (request: ListEntitiesRequest) => {
      // As the entity service does: no scope is public only (fail closed).
      const scope = request.options?.filter?.visibilityScope ?? "public";
      const allowed = new Set(getVisibleContentVisibilities(scope));
      const metadataFilter = request.options?.filter?.metadata;
      const publishedOnly = request.options?.publishedOnly === true;
      return Array.from(entities.values()).filter((e) => {
        if (e.entityType !== request.entityType) return false;
        if (!allowed.has(e.visibility)) return false;
        if (publishedOnly && !isPublished(e)) return false;
        if (!metadataFilter) return true;
        return Object.entries(metadataFilter).every(
          ([key, value]) => e.metadata[key] === value,
        );
      });
    },
    getEntityTypes: () => Array.from(registeredTypes),
    hasEntityType: (type: string) => registeredTypes.has(type),
    createEntity: async (request: { entity: SeedEntity }) => {
      lastCreateRequest = request;
      const entity = request.entity;
      const id = entity.id || `entity-${Date.now()}`;
      entities.set(id, {
        ...entity,
        id,
        visibility: entity.visibility ?? "public",
      });
      entityTypes.add(entity.entityType);
      registeredTypes.add(entity.entityType);
      return { entityId: id, jobId: `job-${id}`, skipped: false };
    },
    createEntityFromMarkdown: async (request: {
      input: {
        entityType: string;
        id: string;
        markdown: string;
        visibility?: BaseEntity["visibility"];
      };
    }) => {
      lastCreateRequest = request;
      const input = request.input;
      markdownCreates.push(input);
      entities.set(input.id, {
        id: input.id,
        entityType: input.entityType,
        content: input.markdown,
        contentHash: "",
        visibility: input.visibility ?? "public",
        metadata: { title: input.id },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
      });
      entityTypes.add(input.entityType);
      registeredTypes.add(input.entityType);
      return { entityId: input.id, jobId: `job-${input.id}`, skipped: false };
    },
    updateEntity: async (request: { entity: BaseEntity }) => {
      lastUpdateRequest = request;
      const entity = request.entity;
      entities.set(entity.id, entity);
      return { entityId: entity.id, jobId: `job-${entity.id}`, skipped: false };
    },
    // The double marks no placeholder, so a failed entry without text is one.
    replaceableFailure: async (request: Parameters<typeof readEntity>[0]) => {
      const entity = await readEntity(request);
      return entity?.metadata["status"] === "failed" &&
        markdownBody(entity.content, { trim: true }) === ""
        ? "untouched"
        : null;
    },
    deleteEntity: async (request: { entityType: string; id: string }) => {
      entities.delete(request.id);
      return true;
    },
    getEntityCounts: async (visibilityScope?: BaseEntity["visibility"]) => {
      const scope = visibilityScope ?? "public";
      const allowed = new Set(getVisibleContentVisibilities(scope));
      const countMap = new Map<string, number>();
      for (const e of entities.values()) {
        if (!allowed.has(e.visibility)) continue;
        countMap.set(e.entityType, (countMap.get(e.entityType) ?? 0) + 1);
      }
      return Array.from(countMap.entries()).map(([entityType, count]) => ({
        entityType,
        count,
      }));
    },
    countEntities: async (request: {
      entityType: string;
      options?: Pick<ListOptions, "publishedOnly" | "filter">;
    }) => {
      const scope = request.options?.filter?.visibilityScope;
      const allowed = scope
        ? new Set(getVisibleContentVisibilities(scope))
        : null;
      const publishedOnly = request.options?.publishedOnly === true;
      return Array.from(entities.values()).filter(
        (e) =>
          e.entityType === request.entityType &&
          (!allowed || allowed.has(e.visibility)) &&
          (!publishedOnly || isPublished(e)),
      ).length;
    },
    serializeEntity: (entity: BaseEntity) => JSON.stringify(entity),
    deserializeEntity: (md: string) => ({ content: md }),
  };

  /**
   * The behaviour above, over a complete entity service.
   *
   * Object.assign returns the intersection of the two, which is assignable to
   * IEntityService without an assertion — the factory contributes every member
   * this fake never implemented, and the behaviour overrides the handful the
   * tests drive. The cast this replaces covered the whole object, so none of
   * those members was checked against the interface at all.
   */
  const entityService: SystemServices["entityService"] = Object.assign(
    createMockEntityService(),
    entityServiceBehaviour,
  );

  const enqueuedJobs: Array<{
    type: string;
    data: unknown;
  }> = [];
  const jobs = {
    // The system tools' own enqueue, over a queue that records what it gets.
    enqueue: createEnqueueJobFn(
      {
        enqueue: async (request): Promise<string> => {
          enqueuedJobs.push({ type: request.type, data: request.data });
          return `job-${Date.now()}`;
        },
      },
      "system",
      false,
    ),
    // No job's owner is installed in this fake.
    has: () => false,
    enqueueBatch: async () => `batch-${Date.now()}`,
    getLastEnqueued: () => enqueuedJobs[enqueuedJobs.length - 1],
    registerHandler: () => {},
    getActiveJobs: async () => [],
    getRecentJobs: async () => [],
    getActiveBatches: async () => [],
    getBatchStatus: async () => null,
    getStatus: async () => null,
    // An accessor the tests read; declared in the annotation below so it is an
    // addition to the namespace rather than an unchecked extra.
  } satisfies SystemServices["jobs"] & {
    getLastEnqueued: () => { type: string; data: unknown } | undefined;
  };

  // Members the system commands never reach throw rather than being absent, so
  // a command that starts calling one says so instead of receiving undefined.
  const unreached = (name: string) => (): never => {
    throw new Error(`${name} is not reachable from the system commands`);
  };

  const conversationService: SystemServices["conversationService"] = {
    getConversation: async () => null,
    listConversations: async () => [],
    searchConversations: async () => [],
    getMessages: async () => [],
    startConversation: unreached("startConversation"),
    addMessage: unreached("addMessage"),
    countMessages: unreached("countMessages"),
    updateConversationMetadata: unreached("updateConversationMetadata"),
    forgetMessages: unreached("forgetMessages"),
    deleteConversation: unreached("deleteConversation"),
    deleteExpiredGuestConversations: unreached(
      "deleteExpiredGuestConversations",
    ),
    close: unreached("close"),
  };

  const runtimeUploads: SystemServices["runtimeUploads"] = {
    retire: unreached("retire"),
    scoped: () => ({
      readRecord: async (): Promise<never> => {
        throw new Error("Upload ref not found");
      },
      read: async (): Promise<never> => {
        throw new Error("Upload ref not found");
      },
      save: unreached("save"),
      remove: unreached("remove"),
      toResponseBody: unreached("toResponseBody"),
      prune: unreached("prune"),
      getUploadDir: unreached("getUploadDir"),
    }),
  };

  // AttachmentProvider rather than a locally invented shape: the fake declared
  // resolve as (...args: unknown[]) => unknown, which accepts providers the
  // real namespace would reject and returns something no caller could use. The
  // cast that used to sit at the end of this object hid both.
  const attachmentProviders = new Map<string, AttachmentProvider>();
  const attachmentKey = (
    sourceEntityType: string,
    attachmentType: string,
  ): string => `${sourceEntityType}:${attachmentType}`;
  const attachments = {
    register: (
      sourceEntityType: string,
      attachmentType: string,
      provider: AttachmentProvider,
    ): (() => void) => {
      const key = attachmentKey(sourceEntityType, attachmentType);
      attachmentProviders.set(key, provider);
      return (): void => {
        attachmentProviders.delete(key);
      };
    },
    resolve: async (
      request: AttachmentResolveRequest,
    ): Promise<PublishMediaData | undefined> => {
      const provider = attachmentProviders.get(
        attachmentKey(request.sourceEntityType, request.attachmentType),
      );
      return provider?.resolve(request);
    },
    key: async (
      request: AttachmentResolveRequest,
    ): Promise<string | undefined> =>
      attachmentProviders
        .get(attachmentKey(request.sourceEntityType, request.attachmentType))
        ?.key?.(request),
    hasProvider: (sourceEntityType: string, attachmentType: string) =>
      attachmentProviders.has(attachmentKey(sourceEntityType, attachmentType)),
    getProviderMetadata: (sourceEntityType: string, attachmentType: string) =>
      attachmentProviders.get(attachmentKey(sourceEntityType, attachmentType))
        ?.metadata,
  } satisfies SystemServices["attachments"];

  return {
    entityService,
    entityRegistry,
    jobs,
    runtimeUploads,
    attachments,
    logger: createSilentLogger("system-test"),
    query: async () => ({ message: "Mock response", summary: "Mock" }),
    getIdentity: () => ({
      name: "Test Brain",
      role: "Test",
      purpose: "Testing",
      values: ["test"],
    }),
    getProfile: () => ({ name: "Test Owner" }),
    getCapacity: async () => ({ limits: [], unanswered: 0 }),
    getReadiness: async () => ({
      status: "ready",
      operationalStatus: "operational",
      checkedAt: "2026-07-30T12:00:00.000Z",
      checks: [],
      resources: {
        memory: { rssBytes: 0, heapUsedBytes: 0, heapTotalBytes: 0 },
        fileDescriptors: null,
        processes: { total: null, zombies: null },
        queue: null,
        projection: { initialized: true, trackedRoots: 0, openCircuits: [] },
        worker: { total: 0, active: 0, stale: 0, latestHeartbeatAgeMs: null },
      },
    }),
    getAppInfo: async () => ({
      model: "test",
      version: "1.0.0",
      uptime: 42,
      entities: 0,
      entityCounts: [],
      embeddings: 0,
      backgroundWork: {
        status: "operational",
        reasons: [],
        worker: {
          state: "active",
          activeSessions: 1,
          staleSessions: 0,
          latestHeartbeatAgeMs: 0,
        },
        queue: {
          duePending: 0,
          processing: 0,
          oldestDuePendingAgeMs: null,
          latestClaimAgeMs: null,
          stalled: false,
        },
      },
      ai: {
        model: "gpt-4.1",
        embeddingModel: "text-embedding-3-small",
      },
      daemons: [],
      endpoints: [],
      interactions: [],
    }),
    searchBudget: DEFAULT_SEARCH_BUDGET,
    analytics: createAnalyticsRegistry(entityRegistry),
    groupRecords: async () => [],
    keptRecords: async () => [],
    memberGroupIds: async () => [],
    memberGroupNames: async () => [],
    studioWorkspaces: new StudioWorkspaceRegistry(),
    permissionService: new PermissionService({}),
    pageUrlOf: () => undefined,
    ...overrides,
    conversationService: {
      ...conversationService,
      ...overrides.conversationService,
    },
    // Test helpers
    getEntities: () => entities,
    addEntities,
    registerEntityTypes,
    getLastEnqueuedJob: () => enqueuedJobs[enqueuedJobs.length - 1],
    getLastCreateRequest: () => lastCreateRequest,
    getLastUpdateRequest: () => lastUpdateRequest,
    getLastMarkdownCreate: () => markdownCreates[markdownCreates.length - 1],
  };
}
