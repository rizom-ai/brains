import { keptHereReason } from "@brains/contracts";
import {
  internalFullScope,
  type EntityChangePayload,
  type ServiceAtprotoProjections,
} from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { type AtprotoConfig } from "./config";
import { listAllRecords, recordKeyOf } from "@brains/atproto-client";
import type { PublishingTaskQueue } from "./publishing-tasks";
import { isCurrentRecord } from "./record-reconcile";
import type { AtprotoContext } from "./atproto-context";
import { entityPageUrl } from "@brains/site-composition";
import {
  type PublishEntityOptions,
  type PublishEntityResult,
} from "./publish-contracts";
import {
  type AtprotoProjectionRegistry,
  validateAtprotoRecord,
  type AtprotoProjection,
  type AtprotoPdsClientLike,
  type AtprotoPublishConfig,
} from "@brains/atproto-contracts";
import { resolveBrainIdentityDids } from "./records";

/** The entity a publish or an entity change names; a change also carries the entity. */
export type EntityTrigger = Pick<
  EntityChangePayload,
  "entityType" | "entityId" | "entity"
>;

/** A signed-in client and the repo its records are written to. */
export interface RepoSession {
  readonly client: AtprotoPdsClientLike;
  readonly repo: string;
}

export function entityTaskKey(payload: EntityTrigger): string {
  return `${payload.entityType}/${payload.entityId}`;
}

/** What the records reach of the service that owns them: its sign-in to the PDS. */
export interface ProjectedRecordsHost {
  openRepo(): Promise<RepoSession>;
  hasPublishingCredentials(): boolean;
}

/**
 * The repo's records of the brain's projected entities: each built from its
 * entity and written, brought in line with the entities, and deleted with
 * them.
 */
export class ProjectedRecords {
  private readonly config: AtprotoConfig;
  private readonly publishingTasks: PublishingTaskQueue;
  private readonly host: ProjectedRecordsHost;
  private readonly projectionRegistry: AtprotoProjectionRegistry | undefined;

  constructor(options: {
    config: AtprotoConfig;
    publishingTasks: PublishingTaskQueue;
    host: ProjectedRecordsHost;
    projectionRegistry: AtprotoProjectionRegistry | undefined;
  }) {
    this.config = options.config;
    this.publishingTasks = options.publishingTasks;
    this.host = options.host;
    this.projectionRegistry = options.projectionRegistry;
  }

  private openRepo(): Promise<RepoSession> {
    return this.host.openRepo();
  }

  private hasPublishingCredentials(): boolean {
    return this.host.hasPublishingCredentials();
  }

  /** The entity plugins' projections on the shell the caller's context belongs to. */
  projections(context: AtprotoContext): ServiceAtprotoProjections {
    return this.projectionRegistry ?? context.atprotoProjections;
  }

  /**
   * The entity's page on this brain's site: the site's route for its type at
   * the public domain, when the site gives the type a page at all.
   */
  private pageUrlOf(
    context: AtprotoContext,
    entity: BaseEntity,
  ): string | undefined {
    return entityPageUrl(context.entityDisplay, context.siteUrl, entity);
  }

  async publishProjectedEntity<TRecord extends Record<string, unknown>>(
    context: AtprotoContext,
    options: PublishEntityOptions,
    projection: AtprotoProjection<TRecord>,
    session?: RepoSession,
  ): Promise<PublishEntityResult<TRecord>> {
    const entity = await this.findPublishEntity(context, options);
    const identifier = options.entityId ?? options.slug;
    if (!identifier) {
      throw new Error(
        `${options.entityType} publish requires entityId or slug`,
      );
    }
    if (!entity) {
      throw new Error(`${options.entityType} not found: ${identifier}`);
    }
    if (entity.visibility !== "public") {
      throw new Error(
        `Cannot publish non-public ${options.entityType}: ${identifier}`,
      );
    }
    if (entity.fromBrains?.length) {
      throw new Error(
        `Cannot publish ${options.entityType} ${identifier}: ${keptHereReason(entity.fromBrains)}`,
      );
    }
    if (!isProjectionPublishable(projection, entity)) {
      throw new Error(
        `Cannot publish non-publishable ${options.entityType}: ${identifier}`,
      );
    }

    const repo = this.config.repoDid;
    const pageUrl = this.pageUrlOf(context, entity);

    if (options.dryRun) {
      const record = await this.buildDryRunRecord(
        context,
        projection,
        entity,
        repo,
        options.topics,
      );
      validateAtprotoRecord(projection.lexicon, record);
      return {
        record,
        dryRun: true,
        ...(repo && { repo }),
      };
    }

    const { client, repo: targetRepo } = session ?? (await this.openRepo());
    const record = await projection.buildRecord({
      entity,
      context,
      config: this.recordIdentityOf(context, targetRepo),
      client,
      ...(options.topics && { topics: options.topics }),
      ...(pageUrl && { pageUrl }),
    });
    validateAtprotoRecord(projection.lexicon, record);
    if (!client.putRecord) {
      throw new Error("AT Protocol PDS client does not support record upserts");
    }
    // Upsert under a stable key derived from the source entity so republishing
    // the same entity updates its record in place instead of creating a duplicate.
    const result = await client.putRecord({
      repo: targetRepo,
      collection: projection.collection,
      rkey: deriveAtprotoRecordKey(entity.id),
      ...(projection.validate !== undefined && {
        validate: projection.validate,
      }),
      record,
    });
    await projection.onPublished?.({
      entity,
      context,
      record,
      uri: result.uri,
      cid: result.cid,
    });

    return {
      record,
      repo: targetRepo,
      uri: result.uri,
      cid: result.cid,
      dryRun: false,
    };
  }

  /**
   * The brain and anchor a record names: as the brain card names them, so a
   * brain's records and its card agree without either being configured.
   */
  private recordIdentityOf(
    context: AtprotoContext,
    repo: string | undefined,
  ): AtprotoPublishConfig {
    const { brainDid, anchorDid } = resolveBrainIdentityDids(
      context,
      this.config,
      repo,
    );
    return { brainDid, anchorDid };
  }

  /**
   * The record an entity projects today, built without writing or
   * uploading, as it would be written to `repo`.
   */
  private buildDryRunRecord<TRecord extends Record<string, unknown>>(
    context: AtprotoContext,
    projection: AtprotoProjection<TRecord>,
    entity: BaseEntity,
    repo: string | undefined,
    topics?: string[],
  ): Promise<TRecord> {
    const pageUrl = this.pageUrlOf(context, entity);
    return projection.buildRecord({
      entity,
      context,
      config: this.recordIdentityOf(context, repo),
      ...(topics && { topics }),
      ...(pageUrl && { pageUrl }),
      dryRun: true,
    });
  }

  /**
   * Bring the repo's records in line with the brain's entities, one projected
   * collection at a time: a record for every public, publishable entity, each
   * the one its entity builds today, and none for anything else.
   */
  async reconcileProjectedRecords(context: AtprotoContext): Promise<void> {
    // One sign-in for the whole pass: a PDS rations them, and a first pass
    // may write a record for everything the brain ever published.
    const session = lazy(() => this.openRepo());
    for (const projection of this.projections(context).list()) {
      await this.publishingTasks.runTrigger(
        context,
        {
          operation: "reconcile-records",
          entityType: projection.entityType,
          entityId: "*",
          collection: projection.collection,
        },
        async () =>
          this.reconcileProjectedCollection(
            context,
            projection,
            await session(),
          ),
      );
    }
  }

  private async reconcileProjectedCollection(
    context: AtprotoContext,
    projection: AtprotoProjection,
    session: RepoSession,
  ): Promise<void> {
    const { client, repo } = session;
    if (!client.listRecords) {
      throw new Error("AT Protocol PDS client does not support record listing");
    }
    const listed = await listAllRecords(client.listRecords.bind(client), {
      repo,
      collection: projection.collection,
    });
    const stored = new Map(
      listed.flatMap((record) => {
        const rkey = recordKeyOf(record.uri);
        return rkey ? [[rkey, record.value] as const] : [];
      }),
    );

    const { entityType } = projection;
    const projected = new Map(
      (await context.entityService.listEntities({ entityType }))
        .filter(
          (entity) =>
            entity.visibility === "public" &&
            isProjectionPublishable(projection, entity),
        )
        .map((entity) => [deriveAtprotoRecordKey(entity.id), entity] as const),
    );

    const outdated = await Promise.all(
      [...projected].map(async ([rkey, entity]) => {
        const record = stored.get(rkey);
        if (!record) return entity.id;
        // An entity whose record cannot be built is left to its own write,
        // which reports why.
        const current = await this.buildDryRunRecord(
          context,
          projection,
          entity,
          repo,
        ).then(
          (built) => isCurrentRecord(record, built),
          () => false,
        );
        return current ? undefined : entity.id;
      }),
    );
    const orphaned = [...stored.keys()].filter((rkey) => !projected.has(rkey));

    // Each is settled as its own change would be, in that entity's turn: it
    // is read again, then written or deleted by what it is by then. One at a
    // time, so a first pass does not flood the PDS.
    const unsettled = [...outdated, ...orphaned].filter(
      (entityId) => entityId !== undefined,
    );
    for (const entityId of unsettled) {
      await this.publishingTasks.run(
        entityTaskKey({ entityType, entityId }),
        () =>
          this.reconcileProjectedEntity(
            context,
            { entityType, entityId },
            session,
          ),
      );
    }
  }

  async reconcileProjectedEntity(
    context: AtprotoContext,
    payload: EntityTrigger,
    session?: RepoSession,
  ): Promise<void> {
    const projection = this.projections(context).get(payload.entityType);
    if (!projection || !this.hasPublishingCredentials()) return;

    let entity: BaseEntity | null;
    try {
      entity = await context.entityService.getEntity({
        entityType: payload.entityType,
        id: payload.entityId,
      });
    } catch (error) {
      await this.publishingTasks.reportFailure(
        context,
        {
          operation: "upsert-record",
          entityType: payload.entityType,
          entityId: payload.entityId,
          collection: projection.collection,
        },
        error,
      );
      return;
    }

    if (
      entity?.visibility === "public" &&
      isProjectionPublishable(projection, entity)
    ) {
      await this.publishingTasks.runTrigger(
        context,
        {
          operation: "upsert-record",
          entityType: payload.entityType,
          entityId: payload.entityId,
          collection: projection.collection,
        },
        () =>
          this.publishProjectedEntity(
            context,
            { entityType: payload.entityType, entityId: payload.entityId },
            projection,
            session,
          ),
      );
      return;
    }

    await this.publishingTasks.runTrigger(
      context,
      {
        operation: "delete-record",
        entityType: payload.entityType,
        entityId: payload.entityId,
        collection: projection.collection,
      },
      () => this.deleteProjectedRecord(projection, payload.entityId, session),
    );
  }

  async deleteProjectedEntityFromTrigger(
    context: AtprotoContext,
    payload: EntityTrigger,
  ): Promise<void> {
    const projection = this.projections(context).get(payload.entityType);
    if (
      !projection ||
      !this.hasPublishingCredentials() ||
      (payload.entity && payload.entity.visibility !== "public")
    ) {
      return;
    }

    await this.publishingTasks.runTrigger(
      context,
      {
        operation: "delete-record",
        entityType: payload.entityType,
        entityId: payload.entityId,
        collection: projection.collection,
      },
      () => this.deleteProjectedRecord(projection, payload.entityId),
    );
  }

  private async deleteProjectedRecord(
    projection: AtprotoProjection,
    entityId: string,
    session?: RepoSession,
  ): Promise<void> {
    const { client, repo: targetRepo } = session ?? (await this.openRepo());
    if (!client.deleteRecord) {
      throw new Error(
        "AT Protocol PDS client does not support record deletion",
      );
    }
    await client.deleteRecord({
      repo: targetRepo,
      collection: projection.collection,
      rkey: deriveAtprotoRecordKey(entityId),
    });
  }

  // Full scope: the publish gate names why a non-public entity is refused;
  // an unscoped read sees public entities only and reports it as missing.
  private async findPublishEntity(
    context: AtprotoContext,
    options: PublishEntityOptions,
  ): Promise<BaseEntity | null> {
    if (options.entityId) {
      return context.entityService.getEntity({
        entityType: options.entityType,
        id: options.entityId,
        visibilityScope: internalFullScope(
          "atproto publish gate rejects non-public",
        ),
      });
    }

    if (options.slug) {
      return (
        (
          await context.entityService.listEntities({
            entityType: options.entityType,
            options: {
              filter: {
                metadata: { slug: options.slug },
                visibilityScope: internalFullScope(
                  "atproto publish gate rejects non-public",
                ),
              },
            },
          })
        )[0] ?? null
      );
    }

    return null;
  }
}

// AT Protocol record keys allow [A-Za-z0-9._~:-] up to 512 chars. Entity ids are
// already within that set, but sanitize defensively so any entity type is safe.
function deriveAtprotoRecordKey(entityId: string): string {
  const sanitized = entityId.replace(/[^A-Za-z0-9._~:-]/g, "_").slice(0, 512);
  return sanitized.length > 0 ? sanitized : "self";
}

/** A value made on first ask and handed to every later one. */
function lazy<T>(make: () => T): () => T {
  let made: { readonly value: T } | undefined;
  return () => (made ??= { value: make() }).value;
}

function isProjectionPublishable(
  projection: Pick<AtprotoProjection, "isPublishable">,
  entity: BaseEntity,
): boolean {
  return projection.isPublishable?.(entity) ?? true;
}
