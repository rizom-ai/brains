import {
  entityCreatedChannel,
  entityDeletedChannel,
  entityUpdatedChannel,
  internalFullScope,
  SYSTEM_CHANNELS,
  type EntityChangePayload,
  type ServiceAtprotoProjections,
} from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { Logger } from "@brains/utils/logger";
import { publishCompletedChannel } from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import { type FetchLike } from "@brains/utils/fetch-like";
import {
  createSafePublicFetch,
  UnsafePublicResourceError,
  type ResolveHostname,
} from "@brains/utils/safe-public-fetch";
import {
  atprotoConfigSchema,
  type AtprotoConfig,
  type AtprotoConfigInput,
} from "./config";
import {
  AtprotoPdsClient,
  listAllRecords,
  recordKeyOf,
} from "@brains/atproto-client";
import {
  AtprotoIdentityResolver,
  DiscoveryRejectionError,
} from "./identity-resolver";
import { PublishingTaskQueue } from "./publishing-tasks";
import { isCurrentRecord } from "./record-reconcile";
import type { AtprotoBus, AtprotoContext } from "./atproto-context";
import { EntityUrlGenerator } from "@brains/site-composition";
import {
  type DiscoverBrainCardResult,
  type DiscoverBrainCardsOptions,
  type DiscoverBrainCardsResult,
  type PublishBrainCardOptions,
  type PublishBrainCardResult,
  type PublishEntityOptions,
  type PublishEntityResult,
  type PublishPostOptions,
  type PublishPostResult,
} from "./publish-contracts";

export * from "./publish-contracts";
import {
  atprotoBrainCardConflictChannel,
  atprotoBrainCardDiscoveredChannel,
  atprotoBrainCardUnavailableChannel,
  atprotoJetstreamGapChannel,
  type AtprotoProjectionRegistry,
  atprotoBrainCardDiscoveredPayloadSchema,
  canonicalAtprotoLexicons,
  listCanonicalAtprotoLexicons,
  validateAtprotoRecord,
  type AtprotoBrainCardRecord,
  type AtprotoProjection,
  type AtprotoPdsClientLike,
  type AtprotoPublishConfig,
} from "@brains/atproto-contracts";
import { buildBrainCardRecord, resolveBrainIdentityDids } from "./records";
import {
  JetstreamConsumer,
  type CreateJetstreamSocket,
  type JetstreamDiscoveryOutcome,
} from "./jetstream-consumer";

const brainCardLexicon = canonicalAtprotoLexicons["ai.rizom.brain.card"];

/** The entity a publish or an entity change names; a change also carries the entity. */
type EntityTrigger = Pick<
  EntityChangePayload,
  "entityType" | "entityId" | "entity"
>;

export interface AtprotoPluginDeps {
  createPdsClient?: (config: {
    pdsEndpoint: string;
    identifier: string;
    appPassword: string;
    fetch?: FetchLike | undefined;
  }) => AtprotoPdsClientLike;
  projectionRegistry?: AtprotoProjectionRegistry;
  fetch?: FetchLike;
  resolveHostname?: ResolveHostname;
  createJetstreamSocket?: CreateJetstreamSocket;
  now?: () => number;
  random?: () => number;
}

/** A signed-in client and the repo its records are written to. */
interface RepoSession {
  readonly client: AtprotoPdsClientLike;
  readonly repo: string;
}

function entityTaskKey(payload: EntityTrigger): string {
  return `${payload.entityType}/${payload.entityId}`;
}

const BRAIN_CARD_COLLECTION = "ai.rizom.brain.card";
const BRAIN_CARD_RKEY = "self";
const LEXICON_SCHEMA_COLLECTION = "com.atproto.lexicon.schema";
const RECORD_RECONCILE_TASK = "reconcile-records";
const MAX_DISCOVERY_REPOS = 50;
// Identity inputs arrive through SYSTEM_CHANNELS.identityChanged, after the
// shell's identity caches hold them.
const BRAIN_CARD_SKILL_ENTITY_TYPE = "skill";

/**
 * The brain on the AT Protocol, as its plugin class was: the brain card
 * published and kept current, the canonical lexicon schemas when the brain
 * is their authority, projected entities following every publish and
 * change, and peers' cards discovered from Jetstream. The package's setup
 * builds it, hands it the bus and starts it once the brain is ready.
 */
export class AtprotoService {
  private readonly deps: AtprotoPluginDeps;
  private readonly config: AtprotoConfig;
  private readonly logger: Logger;
  private readonly publishingTasks: PublishingTaskQueue;
  private readonly discoveryFetch: FetchLike;
  private readonly identity: AtprotoIdentityResolver;
  private jetstreamConsumer: JetstreamConsumer | undefined;
  private fullBootObserved = false;
  /** A card publish is queued and has not yet read the brain's state. */
  private brainCardPublishPending = false;
  /**
   * Set once ready has scheduled the boot publish. Changes before that are
   * covered by it; changes after it (a pending initial import) republish.
   */
  private brainCardTriggersArmed = false;

  constructor(
    config: AtprotoConfigInput = {},
    deps: AtprotoPluginDeps = {},
    logger: Logger,
  ) {
    this.config = atprotoConfigSchema.parse(config);
    this.deps = deps;
    this.logger = logger;
    this.discoveryFetch = createSafePublicFetch({
      ...(deps.fetch && { fetchFn: deps.fetch }),
      ...(deps.resolveHostname && { resolveHostname: deps.resolveHostname }),
      timeoutMs: this.config.jetstream.requestTimeoutMs,
      maxResponseBytes: this.config.jetstream.maxResponseBytes,
      maxRedirects: this.config.jetstream.maxRedirects,
    });
    this.publishingTasks = new PublishingTaskQueue(this.logger, () =>
      this.hasPublishingCredentials(),
    );
    this.identity = new AtprotoIdentityResolver({
      fetch: this.discoveryFetch,
      pdsEndpoint: this.config.pdsEndpoint,
      identifier: this.config.identifier ?? "",
      appPassword: this.config.appPassword ?? "",
      requestTimeoutMs: this.config.jetstream.requestTimeoutMs,
      resolveHostname: deps.resolveHostname,
      createPdsClient: deps.createPdsClient,
    });
  }

  /**
   * Hear what keeps the brain's records current, as the class subscribed
   * and observed when it registered. A disabled brain hears nothing.
   */
  listen(bus: AtprotoBus, context: AtprotoContext): void {
    if (!this.config.enabled) return;

    // startup-check boots run ready hooks but never broadcast
    // pluginsRegistered; only a full boot may publish to the PDS.
    bus.listen(
      SYSTEM_CHANNELS.pluginsRegistered,
      () => {
        this.fullBootObserved = true;
      },
      { mode: "subscribe" },
    );

    // Startup content is in place: the entities are the ones the repo should
    // mirror. Never earlier — a database still importing holds none, and
    // every record would look like an orphan.
    bus.listen(
      SYSTEM_CHANNELS.startupContentSettled,
      () => {
        void this.publishingTasks.run(RECORD_RECONCILE_TASK, () =>
          this.reconcileProjectedRecords(context),
        );
      },
      { mode: "subscribe" },
    );

    // publish:completed is the publish pipeline's broadcast after a publish
    // succeeds.
    bus.listen(
      publishCompletedChannel,
      ({ payload }) => {
        void this.publishingTasks.run(entityTaskKey(payload), () =>
          this.reconcileProjectedEntity(context, payload),
        );
      },
      { mode: "subscribe" },
    );

    // Entity changes arrive from both processes of the runtime; the
    // projection follows every one of them. An entity that arrives public,
    // such as a doc an import creates, is published when it is created.
    for (const channel of [entityCreatedChannel, entityUpdatedChannel]) {
      bus.listen(
        channel,
        ({ payload }) => {
          void this.publishingTasks.run(entityTaskKey(payload), () =>
            this.reconcileProjectedEntity(context, payload),
          );
        },
        { mode: "observe" },
      );
    }

    bus.listen(
      entityDeletedChannel,
      ({ payload }) => {
        void this.publishingTasks.run(entityTaskKey(payload), () =>
          this.deleteProjectedEntityFromTrigger(context, payload),
        );
      },
      { mode: "observe" },
    );

    // Skills are read from storage when the card is built, so their entity
    // events are safe triggers; every lifecycle change alters the card.
    for (const channel of [
      entityCreatedChannel,
      entityUpdatedChannel,
      entityDeletedChannel,
    ]) {
      bus.listen(
        channel,
        ({ payload }) => {
          if (
            this.brainCardTriggersArmed &&
            payload.entityType === BRAIN_CARD_SKILL_ENTITY_TYPE
          ) {
            this.scheduleBrainCardPublish(context);
          }
        },
        { mode: "observe" },
      );
    }

    bus.listen(
      SYSTEM_CHANNELS.identityChanged,
      () => {
        if (this.brainCardTriggersArmed) this.scheduleBrainCardPublish(context);
      },
      { mode: "subscribe" },
    );
  }

  /**
   * Queue a card publish unless one is already waiting: a queued publish has
   * not read the brain's state yet, so it already covers this change.
   */
  private scheduleBrainCardPublish(context: AtprotoContext): void {
    if (this.brainCardPublishPending) return;
    this.brainCardPublishPending = true;
    void this.publishingTasks.run(
      `${BRAIN_CARD_COLLECTION}/${BRAIN_CARD_RKEY}`,
      () => {
        this.brainCardPublishPending = false;
        return this.publishingTasks.runTrigger(
          context,
          {
            operation: "publish-card",
            entityType: "brain-card",
            entityId: BRAIN_CARD_RKEY,
            collection: BRAIN_CARD_COLLECTION,
          },
          () => this.publishBrainCard(context),
        );
      },
    );
  }

  /** Once the brain is ready, as the class's onReady ran. */
  async ready(context: AtprotoContext): Promise<void> {
    if (!this.config.enabled || !this.fullBootObserved) return;

    // Scheduled, not awaited: readyPlugins() is on the boot path, and an
    // unresponsive PDS must not stall startup. Shutdown drains the tasks.
    this.scheduleBrainCardPublish(context);
    this.brainCardTriggersArmed = true;

    if (this.config.lexiconAuthority) {
      void this.publishingTasks.run(LEXICON_SCHEMA_COLLECTION, () =>
        this.publishCanonicalLexiconSchemas(context),
      );
    }

    if (this.config.jetstream.enabled && !this.jetstreamConsumer) {
      this.jetstreamConsumer = new JetstreamConsumer({
        context,
        config: this.config.jetstream,
        callbacks: {
          discover: async (
            repoDid,
            options,
          ): Promise<JetstreamDiscoveryOutcome> => {
            const result = (
              await this.discoverBrainCards(context, {
                repos: [repoDid],
                allowNewCandidates: options.allowNewCandidate,
              })
            ).results[0];
            return result
              ? {
                  status: result.status,
                  ...(result.created !== undefined && {
                    created: result.created,
                  }),
                  ...(result.retryable !== undefined && {
                    retryable: result.retryable,
                  }),
                  ...(result.error && { error: result.error }),
                }
              : {
                  status: "skipped",
                  retryable: true,
                  error: "Discovery returned no result",
                };
          },
          markUnavailable: async (repoDid, observedAt): Promise<void> => {
            const staleAfter = new Date(
              Date.parse(observedAt) +
                this.config.jetstream.staleCandidateRetentionDays *
                  24 *
                  60 *
                  60 *
                  1000,
            ).toISOString();
            await context.messaging.broadcast(
              atprotoBrainCardUnavailableChannel,
              {
                repoDid,
                observedAt,
                staleAfter,
                reason: "deleted",
              },
            );
          },
          publishHeartbeat: async (): Promise<void> => {
            if (!this.hasPublishingCredentials()) return;
            await this.publishBrainCard(context);
          },
          reportGap: async (payload): Promise<void> => {
            await context.messaging.broadcast(atprotoJetstreamGapChannel, {
              ...payload,
              observedAt: new Date(
                this.deps.now?.() ?? Date.now(),
              ).toISOString(),
            });
          },
        },
        ...(this.deps.createJetstreamSocket && {
          createSocket: this.deps.createJetstreamSocket,
        }),
        ...(this.deps.now && { now: this.deps.now }),
        ...(this.deps.random && { random: this.deps.random }),
      });
      await this.jetstreamConsumer.start();
    }
  }

  /** When the package shuts down, as the class's onShutdown ran. */
  async shutdown(): Promise<void> {
    await this.jetstreamConsumer?.stop();
    this.jetstreamConsumer = undefined;
    await this.publishingTasks.settle();
  }

  async publishBrainCard(
    context: AtprotoContext,
    options: PublishBrainCardOptions = {},
  ): Promise<PublishBrainCardResult> {
    const configuredRepo = this.config.repoDid;

    if (options.dryRun) {
      const record = await buildBrainCardRecord(
        context,
        this.config,
        configuredRepo,
      );
      validateAtprotoRecord(brainCardLexicon, record);
      return {
        record,
        dryRun: true,
        ...(configuredRepo && { repo: configuredRepo }),
      };
    }

    const appPassword = this.resolveAppPassword();
    if (!this.config.identifier || !appPassword) {
      throw new Error(
        "AT Protocol publishing requires identifier and app password configuration",
      );
    }

    const client = this.createPdsClient(appPassword);
    const session = await client.createSession();
    const targetRepo = configuredRepo ?? session.did;
    const record = await buildBrainCardRecord(context, this.config, targetRepo);
    validateAtprotoRecord(brainCardLexicon, record);
    if (!client.putRecord) {
      throw new Error("AT Protocol PDS client does not support record upserts");
    }
    const result = await client.putRecord({
      repo: targetRepo,
      collection: "ai.rizom.brain.card",
      rkey: "self",
      validate: false,
      record,
    });

    return {
      record,
      repo: targetRepo,
      uri: result.uri,
      cid: result.cid,
      dryRun: false,
    };
  }

  /** The entity plugins' projections on the shell the caller's context belongs to. */
  private projections(context: AtprotoContext): ServiceAtprotoProjections {
    return this.deps.projectionRegistry ?? context.atprotoProjections;
  }

  async publishEntity(
    context: AtprotoContext,
    options: PublishEntityOptions,
  ): Promise<PublishEntityResult> {
    const projection = this.projections(context).get(options.entityType);
    if (!projection) {
      throw new Error(
        `No AT Protocol projection registered for ${options.entityType}`,
      );
    }

    return this.publishProjectedEntity(context, options, projection);
  }

  async publishPost(
    context: AtprotoContext,
    options: PublishPostOptions,
  ): Promise<PublishPostResult> {
    const projection = this.projections(context).get("post");
    if (!projection) {
      throw new Error("No AT Protocol projection registered for post");
    }

    return this.publishProjectedEntity(
      context,
      { entityType: "post", ...options },
      projection,
    );
  }

  async discoverBrainCards(
    context: AtprotoContext,
    options: DiscoverBrainCardsOptions,
  ): Promise<DiscoverBrainCardsResult> {
    const repos = [...new Set(options.repos.map((repo) => repo.trim()))].filter(
      (repo) => repo.length > 0,
    );
    if (repos.length === 0) {
      throw new Error(
        "AT Protocol discovery requires at least one repo DID or handle",
      );
    }
    if (repos.length > MAX_DISCOVERY_REPOS) {
      throw new Error(
        `AT Protocol discovery accepts at most ${MAX_DISCOVERY_REPOS} repos per batch`,
      );
    }

    const seenRecords = new Set<string>();
    const results: DiscoverBrainCardResult[] = [];
    for (const repo of repos) {
      try {
        const resolved = await this.identity.repos.open(repo);
        const record = await resolved.getRecord({
          collection: BRAIN_CARD_COLLECTION,
          rkey: BRAIN_CARD_RKEY,
        });
        const returnedRepo = parseAtUriRepo(record.uri);
        if (returnedRepo !== resolved.repoDid) {
          throw new DiscoveryRejectionError(
            `Returned AT URI repo does not match candidate ${resolved.repoDid}`,
          );
        }
        if (
          record.uri !==
          `at://${resolved.repoDid}/${BRAIN_CARD_COLLECTION}/${BRAIN_CARD_RKEY}`
        ) {
          throw new DiscoveryRejectionError(
            "Returned AT URI is not the canonical brain-card record",
          );
        }

        try {
          validateAtprotoRecord(brainCardLexicon, record.value);
        } catch (error) {
          throw new DiscoveryRejectionError(getErrorMessage(error));
        }
        const validatedCard = atprotoBrainCardDiscoveredPayloadSchema.parse({
          repoDid: resolved.repoDid,
          uri: record.uri,
          cid: record.cid,
          record: record.value,
        }).record;
        await this.identity.verifyBrainCardIdentity(
          resolved.repoDid,
          validatedCard,
        );
        const created = await this.applyDiscoveryAdmission(
          context,
          resolved.repoDid,
          validatedCard,
          options.allowNewCandidates ?? true,
        );

        const recordKey = `${resolved.repoDid}:${record.uri}:${record.cid}`;
        if (seenRecords.has(recordKey)) {
          results.push({
            repo,
            status: "skipped",
            repoDid: resolved.repoDid,
            uri: record.uri,
            cid: record.cid,
            retryable: false,
            error: "Duplicate brain card in discovery batch",
          });
          continue;
        }
        seenRecords.add(recordKey);
        await context.messaging.broadcast(atprotoBrainCardDiscoveredChannel, {
          repoDid: resolved.repoDid,
          uri: record.uri,
          cid: record.cid,
          record: validatedCard,
        });
        results.push({
          repo,
          status: "discovered",
          repoDid: resolved.repoDid,
          uri: record.uri,
          cid: record.cid,
          created,
        });
      } catch (error) {
        results.push({
          repo,
          status: "skipped",
          retryable:
            !(error instanceof DiscoveryRejectionError) &&
            !(error instanceof UnsafePublicResourceError),
          error: getErrorMessage(error),
        });
      }
    }

    return {
      discovered: results.filter((result) => result.status === "discovered")
        .length,
      skipped: results.filter((result) => result.status === "skipped").length,
      results,
    };
  }

  async validatePdsCredentials(): Promise<boolean> {
    const appPassword = this.resolveAppPassword();
    if (!this.config.identifier || !appPassword) return false;

    try {
      await this.createPdsClient(appPassword).createSession();
      return true;
    } catch (error) {
      this.logger.warn("AT Protocol PDS authentication failed", {
        error: getErrorMessage(error),
      });
      return false;
    }
  }

  /**
   * The entity's page on this brain's site: the site's route for its type at
   * the public domain, when the site gives the type a page at all.
   */
  private pageUrlOf(
    context: AtprotoContext,
    entity: BaseEntity,
  ): string | undefined {
    const routes = new EntityUrlGenerator(context.entityDisplay);
    if (!context.siteUrl || !routes.hasRoute(entity.entityType)) {
      return undefined;
    }
    const slug = entity.metadata["slug"];
    return new URL(
      routes.generateUrl(
        entity.entityType,
        typeof slug === "string" && slug ? slug : entity.id,
      ),
      context.siteUrl,
    ).href;
  }

  private async publishProjectedEntity<TRecord extends Record<string, unknown>>(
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

  private async publishCanonicalLexiconSchemas(
    context: AtprotoContext,
  ): Promise<void> {
    await this.publishingTasks.runTrigger(
      context,
      {
        operation: "upsert-record",
        entityType: "lexicon-schema",
        entityId: "*",
        collection: LEXICON_SCHEMA_COLLECTION,
      },
      async () => {
        const appPassword = this.resolveAppPassword();
        if (!this.config.identifier || !appPassword) {
          throw new Error(
            "AT Protocol publishing requires identifier and app password configuration",
          );
        }

        const client = this.createPdsClient(appPassword);
        const session = await client.createSession();
        const targetRepo = this.config.repoDid ?? session.did;
        if (!client.putRecord) {
          throw new Error(
            "AT Protocol PDS client does not support record upserts",
          );
        }
        const putRecord = client.putRecord.bind(client);

        for (const lexicon of listCanonicalAtprotoLexicons()) {
          await this.publishingTasks.runTrigger(
            context,
            {
              operation: "upsert-record",
              entityType: "lexicon-schema",
              entityId: lexicon.id,
              collection: LEXICON_SCHEMA_COLLECTION,
            },
            () =>
              putRecord({
                repo: targetRepo,
                collection: LEXICON_SCHEMA_COLLECTION,
                rkey: lexicon.id,
                record: {
                  $type: LEXICON_SCHEMA_COLLECTION,
                  ...lexicon,
                },
              }),
          );
        }
      },
    );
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
  private async reconcileProjectedRecords(
    context: AtprotoContext,
  ): Promise<void> {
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

  private async reconcileProjectedEntity(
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

  private async deleteProjectedEntityFromTrigger(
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

  /** Sign in to the PDS, for the repo the brain's records are written to. */
  private async openRepo(): Promise<RepoSession> {
    const appPassword = this.resolveAppPassword();
    if (!this.config.identifier || !appPassword) {
      throw new Error(
        "AT Protocol publishing requires identifier and app password configuration",
      );
    }
    const client = this.createPdsClient(appPassword);
    const session = await client.createSession();
    return { client, repo: this.config.repoDid ?? session.did };
  }

  private hasPublishingCredentials(): boolean {
    return Boolean(
      this.config.enabled &&
      this.config.identifier &&
      this.resolveAppPassword(),
    );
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

  private async applyDiscoveryAdmission(
    context: AtprotoContext,
    repoDid: string,
    record: AtprotoBrainCardRecord,
    allowNewCandidate: boolean,
  ): Promise<boolean> {
    if (!record.siteUrl) {
      throw new DiscoveryRejectionError(
        "Brain card does not advertise a callable web channel",
      );
    }
    const domain = new URL(record.siteUrl).hostname.toLowerCase();
    const deniedDomain = this.config.jetstream.denyDomains
      .map((entry) => entry.toLowerCase())
      .find((entry) => domain === entry || domain.endsWith(`.${entry}`));
    if (deniedDomain) {
      throw new DiscoveryRejectionError(
        `Brain card matched denied domain ${deniedDomain}`,
      );
    }

    const skillKeywords = this.config.jetstream.skillKeywords.map((entry) =>
      entry.toLowerCase(),
    );
    if (skillKeywords.length > 0) {
      const searchable = record.skills
        .flatMap((skill) => [
          skill.name,
          skill.description,
          ...(skill.tags ?? []),
        ])
        .join("\n")
        .toLowerCase();
      if (!skillKeywords.some((keyword) => searchable.includes(keyword))) {
        throw new DiscoveryRejectionError(
          "Brain card did not match configured skill keywords",
        );
      }
    }

    const agents = await context.entityService.listEntities({
      entityType: "agent",
      options: {
        filter: {
          visibilityScope: internalFullScope(
            "jetstream discovery agent dedupe",
          ),
        },
      },
    });
    const existingByDomain = agents.find((agent) => agent.id === domain);
    const existingByRepo = agents.find(
      (agent) => agent.metadata["repoDid"] === repoDid,
    );
    const existingDomainRepo = existingByDomain?.metadata["repoDid"];
    const existingDomainBrain = existingByDomain?.metadata["brainDid"];
    const hasDomainRepoCollision =
      typeof existingDomainRepo === "string" && existingDomainRepo !== repoDid;
    const hasDomainBrainCollision =
      existingDomainRepo === undefined &&
      typeof existingDomainBrain === "string" &&
      existingDomainBrain !== record.brain.did;
    const hasRepoDomainCollision =
      existingByRepo !== undefined && existingByRepo.id !== domain;
    if (
      hasDomainRepoCollision ||
      hasDomainBrainCollision ||
      hasRepoDomainCollision
    ) {
      const existingRepoDid =
        typeof existingDomainRepo === "string" ? existingDomainRepo : undefined;
      await context.messaging.broadcast(atprotoBrainCardConflictChannel, {
        domain,
        ...(existingRepoDid && { existingRepoDid }),
        candidateRepoDid: repoDid,
        observedAt: new Date().toISOString(),
        reason: "ATProto agent identity collision",
      });
      throw new DiscoveryRejectionError(
        `ATProto agent identity collision for ${domain}`,
      );
    }

    const existing = existingByDomain ?? existingByRepo;
    if (existing) return false;
    if (!allowNewCandidate) {
      throw new DiscoveryRejectionError(
        "Jetstream new-agent creation rate cap reached",
      );
    }
    const pendingCount = agents.filter(
      (agent) => agent.metadata["status"] === "discovered",
    ).length;
    if (pendingCount >= this.config.jetstream.pendingCandidateCeiling) {
      throw new DiscoveryRejectionError(
        "Jetstream pending-candidate ceiling reached",
      );
    }
    return true;
  }

  private createPdsClient(appPassword: string): AtprotoPdsClientLike {
    if (this.deps.createPdsClient) {
      return this.deps.createPdsClient({
        pdsEndpoint: this.config.pdsEndpoint,
        identifier: this.config.identifier ?? "",
        appPassword,
      });
    }

    return new AtprotoPdsClient({
      pdsEndpoint: this.config.pdsEndpoint,
      identifier: this.config.identifier ?? "",
      appPassword,
    });
  }

  private resolveAppPassword(): string | undefined {
    return this.config.appPassword;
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

function parseAtUriRepo(uri: string): string | undefined {
  const match = /^at:\/\/([^/]+)/.exec(uri);
  return match?.[1];
}
