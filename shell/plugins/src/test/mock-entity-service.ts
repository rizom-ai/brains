import { sameBrains } from "@brains/contracts";
import {
  getVisibleContentVisibilities,
  entityRevision,
  readAs,
  EntityWriteConflictError,
  normalizeContentVisibility,
  startingVisibility,
  storedFileExtension,
  writesDocument,
  type BaseEntity,
  type CreateEntityRequest,
  type EntityContentForm,
  type EntityMutationResult,
  type EntitySchema,
  type GetEntityRequest,
  type IEntityService,
  type RenameEntityResult,
  type ListEntitiesRequest,
  type UpdateEntityRequest,
  type UpsertEntityRequest,
} from "@brains/entity-service";
import { createMockAssetStore } from "@brains/entity-service/test";
import { computeContentHash } from "@brains/utils/hash";
import { isRecord } from "@brains/utils/is-record";
import { compareIds } from "@brains/utils/sort";
import type { MockEntityStore } from "./mock-entity-store";
import { createMockReceiptMethods } from "./mock-entity-receipts";

/**
 * A stateful EntityService double over a shared store.
 *
 * It fakes what a map can honestly fake — create, read, update, delete, list,
 * and the export-intent bookkeeping — and refuses the rest loudly. A fake that
 * quietly returned nothing for a database-backed query would make a test
 * asserting that query meaningless.
 */
export function createMockEntityService(
  store: MockEntityStore,
): IEntityService {
  // Read the way the real service reconstructs a row: the stored markdown goes
  // through the type's adapter, whose parsed fields (a declared type's
  // decoded body among them) replace the stored ones. Metadata and visibility
  // stay as stored, as the database columns are the source of truth there. A
  // row the adapter cannot parse is unreadable, as it is to the real service:
  // a get finds nothing and a list leaves it out. A source read hands a
  // declared type's stored markdown back, as the real service does.
  function readEntity(entity: BaseEntity, source?: boolean): BaseEntity | null {
    const adapter = store.adapters.get(entity.entityType);
    if (typeof adapter?.fromMarkdown !== "function") return entity;
    let fields: Partial<BaseEntity>;
    try {
      fields = adapter.fromMarkdown(entity.content);
    } catch {
      // The real service logs such a row and leaves it out of every read;
      // null is that answer, which a caller tells apart from a record.
      return null;
    }
    const {
      metadata: _parsedMetadata,
      visibility: _parsedVisibility,
      ...parsed
    } = fields;
    return {
      ...entity,
      ...parsed,
      ...(source === true &&
        adapter.metadataFromFrontmatter === true && {
          content: entity.content,
        }),
      metadata: entity.metadata,
    };
  }

  // The real publish gate: the statuses the type's adapter declares
  // published, every status but those it withholds, or, for a type that
  // declares neither, published, active, or no status at all.
  function isPublished(entity: BaseEntity): boolean {
    const status = entity.metadata["status"];
    const adapter = store.adapters.get(entity.entityType);
    if (adapter?.publishedStatuses && adapter.publishedStatuses.length > 0) {
      return (
        typeof status === "string" && adapter.publishedStatuses.includes(status)
      );
    }
    if (status === undefined) return true;
    if (
      adapter?.unpublishedStatuses &&
      adapter.unpublishedStatuses.length > 0
    ) {
      return !(
        typeof status === "string" &&
        adapter.unpublishedStatuses.includes(status)
      );
    }
    return status === "published" || status === "active";
  }

  // As the real query layer: unscoped reads see public only, and what another
  // brain's words went into is read by nobody outside.
  const readableAt = (
    scope: BaseEntity["visibility"] = "public",
  ): ((entity: BaseEntity) => boolean) => {
    const levels = new Set(getVisibleContentVisibilities(scope));
    return ({ visibility, fromBrains }) =>
      levels.has(visibility) && (scope !== "public" || !fromBrains?.length);
  };

  // As the real service: only this brain's own people are told who made a
  // record and who last changed it, which a scope wider than public says.
  const toldMaker = (
    entity: BaseEntity,
    scope: BaseEntity["visibility"] = "public",
  ): BaseEntity => {
    // Untouched when there is nothing to leave out: a copy reads every field.
    if (
      scope !== "public" ||
      (entity.createdBy === undefined && entity.updatedBy === undefined)
    )
      return entity;
    const { createdBy: _maker, updatedBy: _changer, ...rest } = entity;
    return rest;
  };

  // Overloaded like the real service: without a schema reads return the
  // stored BaseEntity view; with one they parse, so T is proven not asserted.
  async function getEntityFake(
    request: GetEntityRequest,
  ): Promise<BaseEntity | null>;
  async function getEntityFake<T extends BaseEntity>(
    request: GetEntityRequest,
    schema: EntitySchema<T>,
  ): Promise<T | null>;
  async function getEntityFake(
    request: GetEntityRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<BaseEntity | null> {
    const entity = store.entities.get(
      store.entityKey(request.entityType, request.id),
    );
    if (!entity) return null;
    if (!readableAt(request.visibilityScope)(entity)) return null;
    if (request.publishedOnly && !isPublished(entity)) return null;
    const read = readEntity(
      toldMaker(entity, request.visibilityScope),
      request.source,
    );
    if (!read) return null;
    return schema ? readAs(schema, read) : read;
  }

  // Mirrors the real query layer's ORDER BY: system fields come from the
  // entity, everything else from metadata; NULLs sort smallest (SQLite),
  // nullsFirst / nullsLast force them ahead / behind regardless of direction,
  // and entities that tie on every field list by id.
  function sortFieldValue(entity: BaseEntity, field: string): unknown {
    if (field === "id" || field === "created" || field === "updated") {
      return entity[field];
    }
    return entity.metadata[field];
  }

  function compareBySortFields(
    left: BaseEntity,
    right: BaseEntity,
    sortFields: NonNullable<
      NonNullable<ListEntitiesRequest["options"]>["sortFields"]
    >,
  ): number {
    for (const { field, direction, nullsFirst, nullsLast } of sortFields) {
      const a = sortFieldValue(left, field);
      const b = sortFieldValue(right, field);
      const aNull = a === null || a === undefined;
      const bNull = b === null || b === undefined;
      if (aNull || bNull) {
        if (aNull && bNull) continue;
        if (nullsFirst) return aNull ? -1 : 1;
        if (nullsLast) return aNull ? 1 : -1;
        // SQLite: NULL is smaller than every value.
        const nullCmp = aNull ? -1 : 1;
        if (direction === "desc") return -nullCmp;
        return nullCmp;
      }
      const cmp =
        typeof a === "number" && typeof b === "number"
          ? a - b
          : String(a) < String(b)
            ? -1
            : String(a) > String(b)
              ? 1
              : 0;
      if (cmp !== 0) return direction === "desc" ? -cmp : cmp;
    }
    return compareIds(left.id, right.id);
  }

  function filterEntitiesFake(request: ListEntitiesRequest): BaseEntity[] {
    let results = Array.from(store.entities.values())
      .filter((e) => e.entityType === request.entityType)
      .filter(readableAt(request.options?.filter?.visibilityScope));
    const { ids, afterId } = request.options?.filter ?? {};
    if (ids) {
      const selected = new Set(ids);
      results = results.filter(({ id }) => selected.has(id));
    }
    if (afterId !== undefined)
      results = results.filter(({ id }) => compareIds(id, afterId) > 0);
    const exactVisibility = request.options?.filter?.visibility;
    if (exactVisibility)
      results = results.filter(
        (entity) => entity.visibility === exactVisibility,
      );
    const contentContains = request.options?.filter?.contentContains
      ?.trim()
      .toLowerCase();
    if (contentContains)
      results = results.filter((entity) =>
        entity.content.toLowerCase().includes(contentContains),
      );
    if (request.options?.publishedOnly) {
      results = results.filter(isPublished);
    }
    if (request.options?.filter?.currentOnly) {
      results = results.filter(
        ({ metadata, frozen }) =>
          !frozen &&
          metadata["status"] !== "superseded" &&
          metadata["superseded"] !== true,
      );
    }
    if (request.options?.filter?.metadata) {
      const filterEntries = Object.entries(request.options.filter.metadata);
      results = results.filter((e) =>
        filterEntries.every(([key, value]) => e.metadata[key] === value),
      );
    }
    const prefixEntries = Object.entries(
      request.options?.filter?.metadataPrefix ?? {},
    );
    results = results.filter((e) =>
      prefixEntries.every(([key, prefix]) => {
        const value = e.metadata[key];
        return typeof value === "string" && value.startsWith(prefix);
      }),
    );
    const includesEntries = Object.entries(
      request.options?.filter?.metadataIncludes ?? {},
    );
    results = results.filter((e) =>
      includesEntries.every(([key, element]) => {
        const value = e.metadata[key];
        return (
          Array.isArray(value) &&
          value.some(
            (item: unknown) =>
              isRecord(item) &&
              Object.entries(element).every(
                ([field, expected]) => item[field] === expected,
              ),
          )
        );
      }),
    );
    return results;
  }

  async function listEntitiesFake(
    request: ListEntitiesRequest,
  ): Promise<BaseEntity[]>;
  async function listEntitiesFake<T extends BaseEntity>(
    request: ListEntitiesRequest,
    schema: EntitySchema<T>,
  ): Promise<T[]>;
  async function listEntitiesFake(
    request: ListEntitiesRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<BaseEntity[]> {
    const sortFields = request.options?.sortFields ?? [
      { field: "updated", direction: "desc" as const },
    ];
    const offset = request.options?.offset ?? 0;
    const limit = request.options?.limit;
    const results = filterEntitiesFake(request)
      .sort((left, right) => compareBySortFields(left, right, sortFields))
      .slice(offset, limit === undefined ? undefined : offset + limit)
      .flatMap(
        (entity) =>
          readEntity(
            toldMaker(entity, request.options?.filter?.visibilityScope),
            request.options?.source,
          ) ?? [],
      );
    return schema ? results.map((entity) => readAs(schema, entity)) : results;
  }

  const startsAt = (entityType: string): BaseEntity["visibility"] =>
    startingVisibility(entityType, { getEntityTypeConfig: store.typeConfig });

  const assetStore = createMockAssetStore();
  const service: IEntityService = {
    ...createMockReceiptMethods(store),
    ...assetStore,
    createEntity: async <T extends BaseEntity>(
      request: CreateEntityRequest<T>,
    ): Promise<EntityMutationResult> => {
      // `EntityInput<T>` leaves id, timestamps and contentHash to the service,
      // so the fake fills them the way the real one does rather than assuming
      // the caller passed a complete entity.
      // Who made it is whoever the write is for, whatever the entity says.
      const {
        groups,
        fromBrains,
        createdBy: _claimed,
        updatedBy: _claimedChange,
        ...input
      } = request.entity;
      const maker = request.options?.eventContext?.actor;
      const now = new Date().toISOString();
      const id = input.id ?? `entity-${Date.now()}`;
      if (
        request.options?.conditionalWrite?.expectedRevision === null &&
        store.entities.has(store.entityKey(input.entityType, id))
      ) {
        throw new EntityWriteConflictError(input.entityType, id);
      }
      const entity: BaseEntity = {
        ...input,
        id,
        visibility: normalizeContentVisibility(
          input.visibility ?? startsAt(input.entityType),
        ),
        created: input.created ?? now,
        updated: input.updated ?? now,
        content: input.content,
        metadata: input.metadata,
        entityType: input.entityType,
        contentHash: "",
        ...(groups && { groups }),
        ...(fromBrains && { fromBrains }),
        ...(maker && { createdBy: maker }),
      };
      store.types.add(entity.entityType);
      const { content, metadata } = store.serialize(
        entity,
        undefined,
        request.options,
      );
      const contentHash = computeContentHash(content);
      store.entities.set(store.entityKey(entity.entityType, id), {
        ...entity,
        content,
        metadata,
        contentHash,
      });
      store.markExportIntent(
        entity.entityType,
        id,
        "upsert",
        request.options?.persistenceOrigin,
      );
      return { entityId: id, jobId: `job-${id}`, skipped: false, contentHash };
    },
    createEntityFromMarkdown: async (request: {
      input: {
        entityType: string;
        id: string;
        markdown: string;
        visibility?: BaseEntity["visibility"];
      };
    }): Promise<EntityMutationResult> => {
      const adapter = store.adapters.get(request.input.entityType);
      const parsed = adapter?.fromMarkdown(request.input.markdown) ?? {
        entityType: request.input.entityType,
        content: request.input.markdown,
        metadata: {},
      };
      const now = new Date().toISOString();
      const entity: BaseEntity = {
        ...parsed,
        id: request.input.id,
        entityType: request.input.entityType,
        content: parsed.content ?? request.input.markdown,
        metadata: parsed.metadata ?? {},
        // As the entity service does: an explicit visibility is kept.
        visibility:
          request.input.visibility ?? startsAt(request.input.entityType),
        created: now,
        updated: now,
        contentHash: computeContentHash(
          parsed.content ?? request.input.markdown,
        ),
      };
      return service.createEntity({ entity });
    },
    updateEntity: async <T extends BaseEntity>(
      request: UpdateEntityRequest<T>,
    ): Promise<EntityMutationResult> => {
      const entity = request.entity;
      if (!entity.id) throw new Error("Entity must have an id");
      const { content, metadata } = store.serialize(
        entity,
        store.entities.get(store.entityKey(entity.entityType, entity.id))
          ?.content,
        request.options,
      );
      const contentHash = computeContentHash(content);
      // Mirror the real entity service: a byte-identical write is skipped —
      // no store, no event, no job.
      const existing = store.entities.get(
        store.entityKey(entity.entityType, entity.id),
      );
      if (
        request.options?.expectedContentHash !== undefined &&
        existing?.contentHash !== request.options.expectedContentHash
      ) {
        return {
          entityId: entity.id,
          jobId: "",
          skipped: true,
          skipReason: "content-conflict" as const,
        };
      }
      const condition = request.options?.conditionalWrite;
      if (
        condition &&
        (existing ? entityRevision(existing) : null) !==
          condition.expectedRevision
      ) {
        throw new EntityWriteConflictError(entity.entityType, entity.id);
      }
      if (
        existing?.contentHash === contentHash &&
        existing.visibility === entity.visibility &&
        sameBrains(existing.fromBrains, entity.fromBrains) &&
        JSON.stringify(existing.metadata) === JSON.stringify(metadata)
      ) {
        store.markExportIntent(
          entity.entityType,
          entity.id,
          "upsert",
          request.options?.persistenceOrigin,
        );
        return { entityId: entity.id, jobId: "", skipped: true, contentHash };
      }
      // No later write changes who made it, and only a named writer that is
      // not one of the brain's own services changes who last changed it.
      const writer = request.options?.eventContext?.actor;
      store.entities.set(store.entityKey(entity.entityType, entity.id), {
        ...entity,
        createdBy: existing?.createdBy,
        updatedBy:
          writer && writer.kind !== "service" ? writer : existing?.updatedBy,
        content,
        metadata,
        contentHash,
      });
      store.markExportIntent(
        entity.entityType,
        entity.id,
        "upsert",
        request.options?.persistenceOrigin,
      );
      return {
        entityId: entity.id,
        jobId: `job-${entity.id}`,
        skipped: false,
        contentHash,
      };
    },
    foldEntity: async (request): Promise<EntityMutationResult> => {
      const { source, entity } = structuredClone({
        source: request.source,
        entity: request.entity,
      });
      const targetRevision = request.targetRevision;
      if (source.entityType !== entity.entityType || source.id === entity.id)
        throw new Error("Invalid fold pair");
      const current = (): void => {
        const from = store.entities.get(
          store.entityKey(source.entityType, source.id),
        );
        const into = store.entities.get(
          store.entityKey(entity.entityType, entity.id),
        );
        if (
          from?.entityType !== source.entityType ||
          entityRevision(from) !== source.expectedRevision
        )
          throw new EntityWriteConflictError(source.entityType, source.id);
        if (
          into?.entityType !== entity.entityType ||
          entityRevision(into) !== targetRevision
        )
          throw new EntityWriteConflictError(entity.entityType, entity.id);
        if (
          from.visibility !== entity.visibility ||
          into.visibility !== entity.visibility
        )
          throw new Error("A fold cannot cross visibility scopes");
      };
      current();
      const { content, metadata } = store.serialize(
        entity,
        undefined,
        request.options,
      );
      const prepared = {
        ...entity,
        content,
        metadata,
        contentHash: computeContentHash(content),
      };
      await request.options?.beforeWrite?.(prepared);
      request.options?.signal?.throwIfAborted();
      current();
      // No awaits between mutations: the double models one atomic pair.
      store.entities.set(
        store.entityKey(entity.entityType, entity.id),
        prepared,
      );
      store.entities.delete(store.entityKey(source.entityType, source.id));
      store.markExportIntent(
        entity.entityType,
        entity.id,
        "upsert",
        request.options?.persistenceOrigin,
      );
      store.markExportIntent(
        source.entityType,
        source.id,
        "delete",
        request.options?.persistenceOrigin,
      );
      return {
        entityId: entity.id,
        jobId: `job-${entity.id}`,
        skipped: false,
        contentHash: prepared.contentHash,
      };
    },
    purgeEntityType: async (entityType: string): Promise<number> => {
      const ids = [...store.entities.values()]
        .filter((entity) => entity.entityType === entityType)
        .map((entity) => entity.id);
      ids.forEach((id) => {
        store.entities.delete(store.entityKey(entityType, id));
        store.markExportIntent(entityType, id, "delete", undefined);
      });
      return ids.length;
    },
    deleteEntity: async (
      request: Parameters<IEntityService["deleteEntity"]>[0],
    ): Promise<boolean> => {
      const guard = request.options?.retireIfUnused;
      if (guard) {
        const { entityType, id } = request;
        const prior = store.entities.get(store.entityKey(entityType, id));
        const next = store.entities.get(
          store.entityKey(entityType, guard.replacementId),
        );
        if (
          !prior ||
          prior.visibility !== next?.visibility ||
          Date.parse(prior.created) >= Date.parse(next.created) ||
          entityRevision(prior) !== guard.expectedRevision ||
          entityRevision(next) !== guard.replacementRevision
        )
          return false;
        const mentions = new Set([id, encodeURIComponent(id)]);
        for (const row of store.entities.values()) {
          if (row === prior) continue;
          for (const value of mentions) {
            if (
              row.content.includes(value) ||
              JSON.stringify(row.metadata).includes(value)
            )
              return false;
          }
        }
      }
      const expectedContentHash = request.options?.expectedContentHash;
      if (
        expectedContentHash !== undefined &&
        store.entities.get(store.entityKey(request.entityType, request.id))
          ?.contentHash !== expectedContentHash
      ) {
        return false;
      }
      store.entities.delete(store.entityKey(request.entityType, request.id));
      store.markExportIntent(
        request.entityType,
        request.id,
        "delete",
        request.options?.persistenceOrigin,
      );
      return true;
    },
    // As the real store renames: the same entity under another id.
    addFileOrigin: async (): Promise<void> => {},
    renameEntity: async (request): Promise<RenameEntityResult> => {
      const { entityType, id, newId, options } = request;
      const current = store.entities.get(store.entityKey(entityType, id));
      if (!current) throw new Error(`Entity not found: ${entityType}:${id}`);
      if (
        options?.expectedContentHash !== undefined &&
        current.contentHash !== options.expectedContentHash
      )
        return { renamed: false, skipReason: "content-conflict" };
      if (store.entities.has(store.entityKey(entityType, newId)))
        throw new EntityWriteConflictError(entityType, newId);
      store.entities.delete(store.entityKey(entityType, id));
      store.entities.set(store.entityKey(entityType, newId), {
        ...current,
        id: newId,
      });
      store.markExportIntent(
        entityType,
        id,
        "delete",
        options?.persistenceOrigin,
      );
      store.markExportIntent(
        entityType,
        newId,
        "upsert",
        options?.persistenceOrigin,
      );
      return { renamed: true };
    },
    getEntity: getEntityFake,
    listEntities: listEntitiesFake,
    search: async () => [],
    embedSearchQuery: async () => undefined,
    searchWithDistances: async () => [],
    nearestToEntity: async () => [],
    getEntityTypes: () => Array.from(store.types),
    hasEntityType: (type: string) => store.types.has(type),
    serializeEntity: (entity: BaseEntity) => JSON.stringify(entity),
    unknownFrontmatterKeys: () => [],
    unkeptFrontmatterKeys: () => [],
    unkeptText: () => [],
    deserializeEntity: (markdown: string, entityType: string) =>
      store.adapters.get(entityType)?.fromMarkdown(markdown) ?? {
        content: markdown,
      },
    getAsyncJobStatus: async () => ({ status: "completed" as const }),
    upsertEntity: async <T extends BaseEntity>(
      request: UpsertEntityRequest<T>,
    ): Promise<EntityMutationResult & { created: boolean }> => {
      const entity = request.entity;
      store.types.add(entity.entityType);
      const id = entity.id || `entity-${Date.now()}`;
      const key = store.entityKey(entity.entityType, id);
      const exists = store.entities.has(key);
      const { content, metadata } = store.serialize(
        { ...entity, id },
        undefined,
        request.options,
      );
      const contentHash = computeContentHash(content);
      store.entities.set(key, {
        ...entity,
        id,
        content,
        metadata,
        visibility: entity.visibility,
        contentHash,
      });
      store.markExportIntent(
        entity.entityType,
        id,
        "upsert",
        request.options?.persistenceOrigin,
      );
      return {
        entityId: id,
        jobId: `job-${id}`,
        created: !exists,
        skipped: false,
        contentHash,
      };
    },
    getEntityTypeConfig: store.typeConfig,
    // As the real service reads it: the form a write states nothing about.
    getEntityReadForm: (type): EntityContentForm =>
      writesDocument(store.adapters.get(type) ?? {}, undefined)
        ? "document"
        : "body",
    fileExtension: (type: string) =>
      storedFileExtension(store.typeConfig(type).storage),
    isProjectionOwnedEntity: async () => false,
    releaseProjectionOwnership: async (): Promise<void> => {},
    listPendingEntityExports: async () =>
      [...store.exportIntents.values()].sort(
        (left, right) => left.markedAt - right.markedAt,
      ),
    hasPendingEntityExports: async () => store.exportIntents.size > 0,
    acknowledgeEntityExports: async (request): Promise<number> => {
      let acknowledged = 0;
      for (const intent of request.intents) {
        const key = store.exportKey(intent.entityType, intent.entityId);
        if (store.exportIntents.get(key)?.revision !== intent.revision)
          continue;
        store.exportIntents.delete(key);
        acknowledged += 1;
      }
      return acknowledged;
    },
    getWeightMap: () => ({}),
    countEntities: async (request) => filterEntitiesFake(request).length,
    getEntityCounts: async (
      visibilityScope?: BaseEntity["visibility"],
    ): Promise<Array<{ entityType: string; count: number }>> => {
      const readable = readableAt(visibilityScope);
      const counts = new Map<string, number>();
      for (const entity of store.entities.values()) {
        if (!readable(entity)) continue;
        counts.set(entity.entityType, (counts.get(entity.entityType) ?? 0) + 1);
      }
      return Array.from(counts.entries()).map(([entityType, count]) => ({
        entityType,
        count,
      }));
    },

    // The fake stores serialized entities directly, so there is no separate
    // unresolved form to return.
    getEntityRaw: getEntityFake,
    sharingTarget: async () => null,
    readGrantedEntity: async () => null,
    listRecordsWithGroups: async () => [],
    readableEntries: async ({ entries, visibilityScope }) =>
      entries.filter(({ entityType, id }) => {
        const entity = store.entities.get(store.entityKey(entityType, id));
        return entity !== undefined && readableAt(visibilityScope)(entity);
      }),
    textSimilarity: async () => undefined,
    getEntityWriteSnapshot: async (
      request,
    ): ReturnType<IEntityService["getEntityWriteSnapshot"]> => {
      const entity = await getEntityFake(request);
      return entity
        ? { entity: structuredClone(entity), revision: entityRevision(entity) }
        : null;
    },

    // Embeddings and projections are not modelled: the fake has no vectors, so
    // it reports an empty, ready index rather than pretending to search one.
    storeEmbedding: async (): Promise<boolean> => true,
    countEmbeddings: async (): Promise<number> => 0,
    backfillMissingEmbeddings: async () => ({ queued: 0, skipped: 0 }),
    backfillMissingReads: async () => ({ queued: 0 }),
    reviewArtifact: async () => null,
    replaceableFailure: async () => null,
    expireGenerationStubs: async () => 0,
    fileTextOf: async () => undefined,
    searchTextOf: async (entity: BaseEntity) => entity.content,
    applyFixedVisibility: async () => ({ changed: 0, skipped: 0 }),
    indexAttachments: async (): Promise<void> => {},
    holdFollowersToEntries: async () => ({ changed: 0, skipped: 0 }),
    rewriteRetiredFields: async () => ({ changed: 0, skipped: 0 }),
    reconcileDeclaredMetadata: async () => ({ reconciled: 0 }),
    restateEntity: async () => null,
    rewriteStoredForms: async () => ({ rewritten: 0, restated: [] }),
    isIndexReady: (): boolean => true,
    getIndexReadinessStatus: async () => ({
      ready: true,
      degraded: false,
      activeEmbeddingJobs: 0,
      missingEmbeddings: 0,
      staleEmbeddings: 0,
      failedEmbeddings: 0,
      embeddableEntities: 0,
      embeddedEntities: 0,
    }),
    awaitIndexReady: async () => ({
      ready: true,
      degraded: false,
      activeEmbeddingJobs: 0,
      missingEmbeddings: 0,
      staleEmbeddings: 0,
      failedEmbeddings: 0,
      embeddableEntities: 0,
      embeddedEntities: 0,
    }),
    projectSemanticSpace: async () => ({
      origin: { kind: "centroid" as const },
      points: [],
      neighbors: [],
      distanceRange: { min: 0, max: 0 },
    }),

    reconcileProjectionTargets: async (): Promise<void> => {},
    setProjectionWakeup: () => (): void => {},
    runBulkMutation: async <TResult>(
      _input: { source: string; operationId: string },
      mutation: () => Promise<TResult>,
    ): Promise<TResult> => mutation(),
    prepareDurableBulkMutation: async (): Promise<void> => {},
    finalizeDurableBulkMutationEnqueue: async (): Promise<void> => {},
    failDurableBulkMutationEnqueue: async (): Promise<void> => {},
    runDurableBulkMutationChild: async <TResult>(
      _input: {
        source: string;
        operationId: string;
        rootJobId: string;
        childKey: string;
        expectedChildren: number;
        jobId: string;
      },
      mutation: () => Promise<TResult>,
    ): Promise<TResult> => mutation(),
    settleDurableBulkMutationChild: async () => true,
    recoverProjectionBatches: async () => ({
      fencedCallbacks: 0,
      releasedDurableRoots: 0,
    }),
    areGroupingsReady: () => true,
    ensureGroupingsReady: async () => service.areGroupingsReady(),
    reprojectRegisteredGroupings: async (): Promise<void> => {},
    // Hierarchy grouping is tested against SQLite, not duplicated in this fake.
    queryEntityHierarchy: async (): Promise<never> => {
      throw new Error(
        "createMockShell: inject an entity service for hierarchy queries",
      );
    },
    queryGroupingCatalog: async (): Promise<never> => {
      throw new Error(
        "createMockShell: inject an entity service for grouping queries",
      );
    },
    queryGroupingMembers: async (): Promise<never> => {
      throw new Error(
        "createMockShell: inject an entity service for grouping queries",
      );
    },
    queryGroupingUsage: async (): Promise<never> => {
      throw new Error(
        "createMockShell: inject an entity service for grouping queries",
      );
    },
    // Projection storage is database-backed and cannot be faked usefully. Fail
    // loudly rather than hand back an empty stand-in, which would make a test
    // asserting projection behaviour silently meaningless.
    getProjectionStore: (): never => {
      throw new Error(
        "createMockShell: getProjectionStore is not mocked; use a real entity service for projection tests",
      );
    },

    initialize: async (): Promise<void> => {},
  } satisfies IEntityService;

  return service;
}
