import {
  entityCreatedChannel,
  entityDeletedChannel,
  entityUpdatedChannel,
  SYSTEM_CHANNELS,
} from "@brains/sdk/internal/service-runtime";
import type { Logger } from "@brains/utils/logger";
import { publishCompletedChannel } from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import { type FetchLike } from "@brains/utils/fetch-like";
import {
  createSafePublicFetch,
  type ResolveHostname,
  type GuardedFetch,
} from "@brains/utils/safe-public-fetch";
import {
  atprotoConfigSchema,
  type AtprotoConfig,
  type AtprotoConfigInput,
} from "./config";
import { AtprotoPdsClient } from "@brains/atproto-client";
import { AtprotoIdentityResolver } from "./identity-resolver";
import { PublishingTaskQueue } from "./publishing-tasks";
import type { AtprotoBus, AtprotoContext } from "./atproto-context";
import {
  type DiscoverBrainCardsOptions,
  type DiscoverBrainCardsResult,
  type PublishBrainCardOptions,
  type PublishBrainCardResult,
  type PublishEntityOptions,
  type PublishEntityResult,
  type PublishPostOptions,
  type PublishPostResult,
} from "./publish-contracts";
import {
  BRAIN_CARD_COLLECTION,
  BRAIN_CARD_RKEY,
  BrainCardDiscovery,
  brainCardLexicon,
} from "./brain-card-discovery";
import {
  ProjectedRecords,
  entityTaskKey,
  type RepoSession,
} from "./projected-records";

export * from "./publish-contracts";
import {
  atprotoBrainCardUnavailableChannel,
  atprotoJetstreamGapChannel,
  type AtprotoProjectionRegistry,
  listCanonicalAtprotoLexicons,
  validateAtprotoRecord,
  type AtprotoPdsClientLike,
} from "@brains/atproto-contracts";
import { buildBrainCardRecord } from "./records";
import {
  JetstreamConsumer,
  type CreateJetstreamSocket,
  type JetstreamDiscoveryOutcome,
} from "./jetstream-consumer";

export interface AtprotoPluginDeps {
  createPdsClient?: (config: {
    pdsEndpoint: string;
    identifier: string;
    appPassword: string;
    fetch?: GuardedFetch | undefined;
  }) => AtprotoPdsClientLike;
  projectionRegistry?: AtprotoProjectionRegistry;
  fetch?: FetchLike;
  resolveHostname?: ResolveHostname;
  createJetstreamSocket?: CreateJetstreamSocket;
  now?: () => number;
  random?: () => number;
}

const LEXICON_SCHEMA_COLLECTION = "com.atproto.lexicon.schema";
const RECORD_RECONCILE_TASK = "reconcile-records";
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
  private readonly discoveryFetch: GuardedFetch;
  private readonly identity: AtprotoIdentityResolver;
  private readonly records: ProjectedRecords;
  private readonly discovery: BrainCardDiscovery;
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
    this.records = new ProjectedRecords({
      config: this.config,
      publishingTasks: this.publishingTasks,
      host: {
        openRepo: (): Promise<RepoSession> => this.openRepo(),
        hasPublishingCredentials: (): boolean =>
          this.hasPublishingCredentials(),
      },
      projectionRegistry: deps.projectionRegistry,
    });
    this.discovery = new BrainCardDiscovery(this.identity, this.config);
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
          this.records.reconcileProjectedRecords(context),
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
          this.records.reconcileProjectedEntity(context, payload),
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
            this.records.reconcileProjectedEntity(context, payload),
          );
        },
        { mode: "observe" },
      );
    }

    bus.listen(
      entityDeletedChannel,
      ({ payload }) => {
        void this.publishingTasks.run(entityTaskKey(payload), () =>
          this.records.deleteProjectedEntityFromTrigger(context, payload),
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

  async publishEntity(
    context: AtprotoContext,
    options: PublishEntityOptions,
  ): Promise<PublishEntityResult> {
    const projection = this.records
      .projections(context)
      .get(options.entityType);
    if (!projection) {
      throw new Error(
        `No AT Protocol projection registered for ${options.entityType}`,
      );
    }

    return this.records.publishProjectedEntity(context, options, projection);
  }

  async publishPost(
    context: AtprotoContext,
    options: PublishPostOptions,
  ): Promise<PublishPostResult> {
    const projection = this.records.projections(context).get("post");
    if (!projection) {
      throw new Error("No AT Protocol projection registered for post");
    }

    return this.records.publishProjectedEntity(
      context,
      { entityType: "post", ...options },
      projection,
    );
  }

  async discoverBrainCards(
    context: AtprotoContext,
    options: DiscoverBrainCardsOptions,
  ): Promise<DiscoverBrainCardsResult> {
    return this.discovery.discoverBrainCards(context, options);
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
