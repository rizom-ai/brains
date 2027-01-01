import { internalFullScope } from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { PublishResult } from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import { publicationRefusal } from "./pipeline-snapshot";
import { publishAttemptMachine } from "./publish-attempt-machine";
import { publicationMachine } from "./publication-machine";
import type { ProviderRegistry } from "./provider-registry";
import {
  publishableEntity,
  publishableEntitySchema,
  type PublishableEntity,
} from "./schemas/publishable";
import {
  preparePublishContent,
  type PreparedPublishContent,
} from "./tools/publish-content";
import { recordSentPublish } from "./publish-state-updater";
import {
  attemptStateOf,
  PublishAttempts,
  sentResult,
  type PublishAttempt,
  type PublishAttemptLease,
} from "./publish-attempts";
import {
  missingPublishFields,
  PUBLICATION_CHANGED,
  publishRequirementMessage,
} from "./publish-requirements";
import type { PipelineContext } from "./lib/pipeline-context";

export interface PublishEntityInput {
  entityType: string;
  id?: string | undefined;
  slug?: string | undefined;
  expectedContentHash?: string | undefined;
}

export interface PublishEntitySuccess {
  entity: PublishableEntity;
  result: PublishResult;
}

export interface PublishEntityError {
  error: string;
}

/** All a person is told of a publish that threw: the rest is for the log. */
export const PUBLISH_FAILED = "It could not be published.";
const PUBLISH_UNDER_WAY = "A publish of this entry is already under way.";
/** A publish whose process stopped before the provider answered. */
export const PUBLISH_INTERRUPTED =
  "Publishing this was interrupted, so it may already have gone out. Check where it publishes before you retry it.";
const PUBLISH_SENT_UNRECORDED =
  "It was sent, but could not be marked published. Retry it to mark it published; it will not be sent again.";

export type PublishEntityResult = PublishEntitySuccess | PublishEntityError;

/**
 * The entry was left alone: it is no longer waiting to be published, or
 * another publish of it is under way.
 */
export interface PublishEntitySkipped {
  skipped: string;
  because: "not-queued" | "under-way";
}

export type PublishCandidateResolution =
  { entity: PublishableEntity } | { error: string };

export interface PublishEntityExecutor {
  publish(input: PublishEntityInput): Promise<PublishEntityResult>;
  /**
   * Publish an entry because its turn in the queue came. Only an entry that
   * is still queued is published: one set back to draft, published another
   * way or failed since it was queued is skipped, not published and not
   * failed.
   */
  publishQueued(
    input: PublishEntityInput,
  ): Promise<PublishEntityResult | PublishEntitySkipped>;
  /**
   * Settle the publishes whose process stopped in the middle of them. One
   * the provider had answered is recorded as published. One it had not may
   * or may not have gone out: `fail` marks its entity failed, for its owner
   * to decide. The attempt stays on record while the entity is still
   * queued, so that its turn never sends it unasked.
   */
  settleInterrupted(
    fail: (entry: { entityType: string; entityId: string }) => Promise<void>,
  ): Promise<void>;
  /**
   * Resolve and validate a publish candidate without publishing.
   * Shared with the publish tool so confirmation and execution apply the same
   * checks from a single source of truth.
   */
  resolveCandidate(
    input: PublishEntityInput,
  ): Promise<PublishCandidateResolution>;
}

export interface PublishExecutorDeps {
  context: PipelineContext;
  providerRegistry: ProviderRegistry;
  publishAssetPreflight?:
    | {
        ensureOrRetry(entity: BaseEntity): Promise<unknown>;
      }
    | undefined;
  /** How a publish under way is held; the default keeps time by the clock. */
  lease?: PublishAttemptLease | undefined;
}

/**
 * Executes direct provider publishing for a publishable entity.
 *
 * This is the first consolidation seam: direct tools can use the same publish
 * validation/content preparation/state update flow, and queued provider-mode
 * execution can be moved here without changing tool behavior.
 */
export class PublishExecutor implements PublishEntityExecutor {
  private readonly deps: PublishExecutorDeps;
  private readonly attempts: PublishAttempts;
  constructor(deps: PublishExecutorDeps) {
    this.deps = deps;
    this.attempts = new PublishAttempts(deps.context, deps.lease);
  }

  public async resolveCandidate(
    input: PublishEntityInput,
  ): Promise<PublishCandidateResolution> {
    const { entityType, id, slug } = input;

    if (!id && !slug) {
      return { error: "Either 'id' or 'slug' must be provided" };
    }

    const entity = await this.findPublishableEntity(entityType, id, slug);
    if (!entity) {
      const identifier = id ?? slug;
      return { error: `Entity not found: ${entityType}:${identifier}` };
    }

    if (entity.visibility !== "public") {
      return {
        error: `Cannot publish ${entityType}:${entity.id} to a public provider because visibility is ${entity.visibility}`,
      };
    }
    const refusal = publicationRefusal(entity);
    if (refusal) return { error: refusal };

    if (
      input.expectedContentHash !== undefined &&
      entity.contentHash !== input.expectedContentHash
    ) {
      return { error: PUBLICATION_CHANGED };
    }

    if (!publicationMachine.can(entity.metadata.status, "publish")) {
      return { error: "Entity is already published" };
    }

    const missing = missingPublishFields(
      this.deps.context.entityService.getEntityTypeConfig(entityType).publish
        ?.requiredFields,
      entity,
    );
    if (missing.length > 0)
      return { error: publishRequirementMessage(missing) };

    if (!this.deps.providerRegistry.has(entityType)) {
      return {
        error: `No publish provider registered for ${entityType}. Check that the required credentials are configured.`,
      };
    }

    return { entity };
  }

  public async publishQueued(
    input: PublishEntityInput,
  ): Promise<PublishEntityResult | PublishEntitySkipped> {
    const notQueued = (): Promise<PublishEntitySkipped | undefined> =>
      this.notQueued(input);
    // A publish of it already under way, in any process of the brain, is
    // its turn: this one is skipped.
    return (await notQueued()) ?? this.publishOnce(input, notQueued);
  }

  private async notQueued(
    input: PublishEntityInput,
  ): Promise<PublishEntitySkipped | undefined> {
    const entity = await this.findPublishableEntity(
      input.entityType,
      input.id,
      input.slug,
    );
    if (!entity || entity.metadata.status === "queued") return undefined;
    return {
      skipped: `${input.entityType}:${entity.id} is ${entity.metadata.status}, not queued`,
      because: "not-queued",
    };
  }

  public async settleInterrupted(
    fail: (entry: { entityType: string; entityId: string }) => Promise<void>,
  ): Promise<void> {
    const gone = (await this.attempts.list()).filter(
      (attempt) => !this.attempts.isUnderWay(attempt),
    );
    await Promise.all(
      gone.map(async (attempt) => {
        const { entityType, entityId } = attempt;
        const entity = await this.attemptedEntity(attempt);
        if (this.mayHaveGoneOut(attempt, entity)) {
          await fail({ entityType, entityId });
          const failed = await this.attemptedEntity(attempt);
          if (failed?.metadata["status"] === "queued") return;
          await this.attempts.remove(attempt);
          return;
        }
        await this.settle(attempt, entity);
      }),
    );
  }

  private async attemptedEntity(
    attempt: PublishAttempt,
  ): Promise<BaseEntity | null> {
    return this.deps.context.entityService.getEntity({
      entityType: attempt.entityType,
      id: attempt.entityId,
      visibilityScope: internalFullScope("interrupted publish bookkeeping"),
    });
  }

  /** The provider was called and did not answer, and nobody knows more. */
  private mayHaveGoneOut(
    attempt: PublishAttempt,
    entity: BaseEntity | null,
  ): boolean {
    return (
      attemptStateOf(attempt) === "sending" &&
      entity !== null &&
      entity.metadata["status"] !== "published" &&
      entity.metadata["status"] !== "failed"
    );
  }

  /**
   * End an attempt whose owner is gone. Sent, or published since: the entity
   * is recorded as published with what the provider answered, and that is
   * returned. Not known to be sent: nothing is returned.
   */
  private async settle(
    attempt: PublishAttempt,
    entity: BaseEntity | null,
  ): Promise<PublishEntitySuccess | undefined> {
    const result = sentResult(attempt);
    if (!entity || !result) {
      await this.attempts.remove(attempt);
      return undefined;
    }
    const recorded =
      entity.metadata["status"] === "published"
        ? entity
        : await recordSentPublish(this.deps.context, entity, attempt, result);
    await this.attempts.remove(attempt);
    await this.runPublishAssetPreflight(recorded);
    return { entity: publishableEntitySchema.parse(recorded), result };
  }

  /**
   * Call the provider for an attempt on record, and mark the entity
   * published. Once the provider has answered, nothing that follows may
   * lead to a second call: its answer stays on record until the entity says
   * published.
   */
  private async sendHeld(
    attempt: PublishAttempt,
    entity: PublishableEntity,
    send: () => Promise<PublishResult>,
  ): Promise<
    { updated: BaseEntity; result: PublishResult } | PublishEntityError
  > {
    const { entityType, id } = entity;
    const result = await send().catch(async (error: unknown) => {
      await this.attempts.clear(attempt);
      throw error;
    });
    const delivery = { entityType, entityId: id, resultId: result.id };
    let receiptSaved = false;
    try {
      receiptSaved = await this.attempts.sent(attempt, result);
    } catch (error) {
      // The entity store is independent. Still record the confirmed send there.
      this.deps.context.logger.warn("Could not save the publish receipt", {
        ...delivery,
        error: getErrorMessage(error),
      });
    }

    let updated: BaseEntity;
    try {
      updated = await recordSentPublish(
        this.deps.context,
        entity,
        attempt,
        result,
      );
    } catch (error) {
      // A retry only has the receipt it needs if the first write succeeded.
      this.deps.context.logger.error("A sent publish could not be recorded", {
        ...delivery,
        error: getErrorMessage(error),
      });
      return {
        error: receiptSaved
          ? PUBLISH_SENT_UNRECORDED
          : "It was sent, but the delivery could not be recorded. Check the provider and do not send it again.",
      };
    }

    try {
      await this.attempts.clear(attempt);
    } catch (error) {
      // Interrupted-attempt cleanup sees the published entity and removes
      // the record without contacting the provider again.
      this.deps.context.logger.warn("Could not clear a published attempt", {
        ...delivery,
        error: getErrorMessage(error),
      });
    }
    return { updated, result };
  }

  public async publish(
    input: PublishEntityInput,
  ): Promise<PublishEntityResult> {
    const outcome = await this.publishOnce(input);
    // Skipped here only because a publish of it is already under way.
    return "skipped" in outcome ? { error: PUBLISH_UNDER_WAY } : outcome;
  }

  /**
   * Hold the entry before anything slow, so that of two publishes that
   * overlap only one prepares and sends; the other is skipped. `stillWanted`
   * says, once it is prepared, whether a queued turn is still its to take.
   */
  private async publishOnce(
    input: PublishEntityInput,
    stillWanted?: () => Promise<PublishEntitySkipped | undefined>,
  ): Promise<PublishEntityResult | PublishEntitySkipped> {
    const resolution = await this.resolveCandidate(input);
    if ("error" in resolution) return resolution;

    const { entity } = resolution;
    const held = await this.claim(entity);
    if (!("release" in held)) return held;
    return this.prepareAndSend(
      input,
      entity,
      held.attempt,
      stillWanted,
    ).finally(held.release);
  }

  /**
   * Put the attempt on record, or say why not. A provider call cannot be
   * taken back, so the attempt is on record before the publish is prepared
   * and stays until the entity says published.
   */
  private async claim(
    entity: PublishableEntity,
    stale?: PublishAttempt,
  ): Promise<
    | { attempt: PublishAttempt; release: () => void }
    | PublishEntityResult
    | PublishEntitySkipped
  > {
    const { entityType, id } = entity;
    const publishResultIdField =
      this.deps.providerRegistry.getPublishResultIdField(entityType);
    const publishTimestampField =
      this.deps.providerRegistry.getPublishTimestampField(entityType);
    const held = await this.attempts.begin(
      {
        entityType,
        entityId: id,
        ...(publishResultIdField ? { publishResultIdField } : {}),
        ...(publishTimestampField ? { publishTimestampField } : {}),
      },
      stale,
    );
    if (held) return held;
    const kept = await this.attempts.get(entityType, id);
    // It ended between the two reads: try again.
    if (!kept) return this.claim(entity);
    if (this.attempts.isUnderWay(kept)) {
      return {
        skipped: `${entityType}:${id} is being published`,
        because: "under-way",
      };
    }
    // Its owner stopped before it called the provider: nothing went out.
    if (publishAttemptMachine.can(attemptStateOf(kept), "takeOver"))
      return this.claim(entity, kept);
    // Queued still, it would be sent in its turn were the attempt gone: the
    // attempt stays until `settleInterrupted` has failed the entry.
    if (
      entity.metadata.status === "queued" &&
      this.mayHaveGoneOut(kept, entity)
    )
      return { error: PUBLISH_INTERRUPTED };
    // Its owner is gone, so this settles it: nothing is sent now.
    const settled = await this.settle(kept, entity);
    return settled ?? { error: PUBLISH_INTERRUPTED };
  }

  private async prepareAndSend(
    input: PublishEntityInput,
    entity: PublishableEntity,
    attempt: PublishAttempt,
    stillWanted?: () => Promise<PublishEntitySkipped | undefined>,
  ): Promise<PublishEntityResult | PublishEntitySkipped> {
    const provider = this.deps.providerRegistry.get(input.entityType);
    const ready = await this.prepare(input, entity, stillWanted).catch(
      async (error: unknown) => {
        // Nothing went out: a retry may publish it.
        await this.attempts.abandon(attempt);
        throw error;
      },
    );
    if (!("prepared" in ready)) {
      await this.attempts.abandon(attempt);
      return ready;
    }
    const sending = await this.attempts.sending(attempt);
    // Its lease lapsed and another process took the entry over.
    if (!sending) {
      return {
        skipped: `${input.entityType}:${entity.id} is being published`,
        because: "under-way",
      };
    }
    const { bodyContent, imageData, documentData, videoData } = ready.prepared;
    const sent = await this.sendHeld(sending, entity, () =>
      provider.publish(
        bodyContent,
        entity.metadata,
        imageData,
        documentData,
        videoData,
      ),
    );
    if ("error" in sent) return sent;
    const { updated, result } = sent;
    // The markEntityPublished update above also emits entity:updated, which the
    // plugin routes to the same preflight for status changes that bypass this
    // executor (e.g. direct system_update). Running it here too is deliberate:
    // it guarantees preflight for executor-driven publishes regardless of event
    // delivery, and the overlap is collapsed by the job dedupe key.
    await this.runPublishAssetPreflight(updated);

    // Read back as written: it may be a newer version with the publish
    // fields set on it.
    return { entity: publishableEntitySchema.parse(updated), result };
  }

  /**
   * Prepare what goes out, then read the entry again: preparing can take a
   * while, and it may have been published another way, or left the queue,
   * meanwhile.
   */
  private async prepare(
    input: PublishEntityInput,
    entity: PublishableEntity,
    stillWanted?: () => Promise<PublishEntitySkipped | undefined>,
  ): Promise<
    | { prepared: PreparedPublishContent }
    | PublishEntityError
    | PublishEntitySkipped
  > {
    const prepared = await preparePublishContent(this.deps.context, entity);
    const skipped = await stillWanted?.();
    if (skipped) return skipped;
    const current = await this.resolveCandidate(input);
    return "error" in current ? current : { prepared };
  }

  private async runPublishAssetPreflight(entity: BaseEntity): Promise<void> {
    if (!this.deps.publishAssetPreflight) return;
    try {
      await this.deps.publishAssetPreflight.ensureOrRetry(entity);
    } catch (error) {
      this.deps.context.logger.warn("Publish asset preflight failed", {
        entityType: entity.entityType,
        entityId: entity.id,
        error: getErrorMessage(error),
      });
    }
  }

  private async findPublishableEntity(
    entityType: string,
    id?: string,
    slug?: string,
  ): Promise<ReturnType<typeof publishableEntity> | null> {
    // Read at full scope so the visibility gate in resolveCandidate can name
    // why a non-public entity cannot be published; an unscoped read sees
    // public entities only and would report it as missing.
    if (id) {
      const entity = await this.deps.context.entityService.getEntity({
        entityType,
        id,
        visibilityScope: internalFullScope(
          "publish gate rejects non-public entities",
        ),
      });
      // Parsed as the entity service parses a read it is handed a schema for.
      return entity ? publishableEntity(entity) : null;
    }

    if (!slug) return null;

    const entities = await this.deps.context.entityService.listEntities({
      entityType,
      options: {
        filter: {
          metadata: { slug },
          visibilityScope: internalFullScope(
            "publish gate rejects non-public entities",
          ),
        },
        limit: 1,
      },
    });
    const [entity] = entities.map(publishableEntity);
    return entity ?? null;
  }
}
