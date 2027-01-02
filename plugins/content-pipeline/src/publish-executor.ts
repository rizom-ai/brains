import { internalFullScope } from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  internalPublishProvider,
  isPublishNotSent,
  publishRefusalReason,
  type PublishLookup,
  type PublishResult,
} from "@brains/contracts";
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
import {
  markEntityUnconfirmed,
  recordSentPublish,
  stepPublication,
} from "./publish-state-updater";
import {
  attemptInfo,
  attemptStateOf,
  PublishAttempts,
  sentResult,
  type HeldAttempt,
  type PublishAttempt,
  type PublishAttemptLease,
} from "./publish-attempts";
import {
  missingPublishFields,
  PUBLICATION_CHANGED,
  PUBLISH_UNCONFIRMED,
  publishRequirementMessage,
} from "./publish-requirements";
import type { PipelineContext } from "./lib/pipeline-context";

export interface PublishEntityInput {
  entityType: string;
  id?: string | undefined;
  slug?: string | undefined;
  expectedContentHash?: string | undefined;
  /**
   * Send what may already have gone out, as a person decided who was told
   * so. Nothing else is sent this way, and that in no other.
   */
  sendAgain?: boolean | undefined;
}

export interface PublishEntitySuccess {
  entity: PublishableEntity;
  result: PublishResult;
  /** It had gone out before, so nothing was sent now. */
  alreadySent?: true | undefined;
  /** It had a publication date already: this is not the first time. */
  republished?: true | undefined;
}

export interface PublishEntityError {
  error: string;
  /** It may already have gone out: it did not fail, and no retry sends it. */
  unconfirmed?: true | undefined;
}

export const PUBLISH_FAILED = "It could not be published.";

/**
 * What a person is told of a publish that threw: why, when the brain itself
 * refused it. What a provider threw can name hosts and credentials, so that
 * is for the log.
 */
export function publishFailure(error: unknown): string {
  return publishRefusalReason(error) ?? PUBLISH_FAILED;
}
const PUBLISH_UNDER_WAY = "A publish of this entry is already under way.";
const PUBLISH_SENT_UNRECORDED =
  "It was sent, but could not be marked published. Retry it to mark it published; it will not be sent again.";
const UNCONFIRMED: PublishEntityError = {
  error: PUBLISH_UNCONFIRMED,
  unconfirmed: true,
};
const NOT_SENT_AGAIN: PublishEntityError = {
  error:
    "It was not sent this time, but the first time may still have gone out. Check where it publishes before you send it again.",
  unconfirmed: true,
};
const PROVIDER_NOT_ASKED: PublishEntityError = {
  error:
    "It was not sent again: where it publishes could not be asked whether it already went out. Try again later.",
  unconfirmed: true,
};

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
  { entity: PublishableEntity } | PublishEntityError;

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
   * or may not have gone out: its entity says so, for its owner to decide,
   * and the attempt stays on record until that is known.
   */
  settleInterrupted(): Promise<void>;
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
  /** Hears each direct publish that succeeded; the scheduler tells of its own. */
  onPublished?: ((published: PublishEntitySuccess) => void) | undefined;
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
    return this.resolve(input, (entity) => this.standsInTheWay(input, entity));
  }

  /** What an entry's status, or an earlier publish of it, refuses. */
  private async standsInTheWay(
    input: PublishEntityInput,
    entity: PublishableEntity,
  ): Promise<PublishEntityError | undefined> {
    const { status } = entity.metadata;
    const unconfirmed =
      publicationMachine.can(status, "sendAgain") ||
      (publicationMachine.can(status, "doubt") &&
        (await this.lostAttempt(entity)) !== undefined);
    if (unconfirmed) return input.sendAgain ? undefined : UNCONFIRMED;
    if (!publicationMachine.can(status, "publish"))
      return { error: "Entity is already published" };
    return input.sendAgain
      ? { error: "Nothing of this entry is in doubt. Publish it instead." }
      : undefined;
  }

  /** An attempt on record that may have gone out, with nobody on it now. */
  private async lostAttempt(
    entity: Pick<BaseEntity, "entityType" | "id">,
  ): Promise<PublishAttempt | undefined> {
    const kept = await this.attempts.get(entity.entityType, entity.id);
    return kept && !this.attempts.isUnderWay(kept) && this.mayHaveGoneOut(kept)
      ? kept
      : undefined;
  }

  private async resolve(
    input: PublishEntityInput,
    standsInTheWay: (
      entity: PublishableEntity,
    ) => Promise<PublishEntityError | undefined>,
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

    const refused = await standsInTheWay(entity);
    if (refused) return refused;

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

  public async settleInterrupted(): Promise<void> {
    const gone = (await this.attempts.list()).filter(
      (attempt) => !this.attempts.isUnderWay(attempt),
    );
    await Promise.all(
      gone.map(async (attempt) => {
        const entity = await this.attemptedEntity(attempt);
        if (
          entity &&
          entity.metadata["status"] !== "published" &&
          this.mayHaveGoneOut(attempt)
        )
          await this.holdUnconfirmed(attempt, entity);
        else await this.settle(attempt, entity);
      }),
    );
  }

  private async attemptedEntity(
    attempt: PublishAttempt,
  ): Promise<BaseEntity | null> {
    return this.deps.context.entityService.getEntityRaw({
      entityType: attempt.entityType,
      id: attempt.entityId,
      visibilityScope: internalFullScope("interrupted publish bookkeeping"),
    });
  }

  /**
   * The provider was called and did not answer, and nobody knows more. One
   * that publishes inside this brain calls nobody: that did not go out.
   */
  private mayHaveGoneOut(attempt: PublishAttempt): boolean {
    const { entityType } = attempt;
    const { providerRegistry } = this.deps;
    return (
      publishAttemptMachine.can(attemptStateOf(attempt), "answer") &&
      !(
        providerRegistry.has(entityType) &&
        providerRegistry.get(entityType).name === internalPublishProvider.name
      )
    );
  }

  /**
   * Keep on record that an attempt may have gone out, and have its entity
   * say so. What cannot be written now is at the next settling.
   */
  private async holdUnconfirmed(
    attempt: PublishAttempt,
    entity: BaseEntity,
  ): Promise<PublishEntityError> {
    const known =
      publishAttemptMachine.can(attemptStateOf(attempt), "sendAgain") &&
      !this.attempts.isUnderWay(attempt);
    try {
      // Not lost when another process answered for it after all.
      if (known || (await this.attempts.lose(attempt)))
        await markEntityUnconfirmed(
          this.deps.context,
          entity,
          PUBLISH_UNCONFIRMED,
        );
    } catch (error) {
      this.deps.context.logger.error(
        "An unconfirmed publish could not be recorded",
        {
          entityType: entity.entityType,
          entityId: entity.id,
          error: getErrorMessage(error),
        },
      );
    }
    return UNCONFIRMED;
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
    return {
      entity: publishableEntitySchema.parse(recorded),
      result,
      ...publishedBefore(entity, attempt),
    };
  }

  /**
   * Call the provider for an attempt on record. What it throws says that the
   * publish did not go out, or leaves that unknown; only the first may be
   * sent again by a plain retry.
   */
  private async sendHeld(
    attempt: PublishAttempt,
    entity: PublishableEntity,
    send: () => Promise<PublishResult>,
  ): Promise<PublishEntityResult> {
    const answer = await send().then(
      (result) => ({ result }),
      (error: unknown) => ({ error }),
    );
    if ("result" in answer)
      return this.recordAnswer(attempt, entity, answer.result);
    if (isPublishNotSent(answer.error))
      return this.notSent(attempt, answer.error);
    this.deps.context.logger.error("A publish was never confirmed", {
      entityType: entity.entityType,
      entityId: entity.id,
      error: getErrorMessage(answer.error),
    });
    return this.holdUnconfirmed(attempt, entity);
  }

  /**
   * It did not go out this time. That frees the entry, unless an earlier
   * time is in doubt: that it still is.
   */
  private async notSent(
    attempt: PublishAttempt,
    error: unknown,
  ): Promise<PublishEntityError> {
    if (await this.attempts.refuse(attempt)) throw error;
    this.deps.context.logger.error("A publish was not sent again", {
      entityType: attempt.entityType,
      entityId: attempt.entityId,
      error: getErrorMessage(error),
    });
    return NOT_SENT_AGAIN;
  }

  /**
   * Mark the entity published with what the provider answered. Nothing that
   * goes wrong here may lead to a second call: the answer stays on record
   * until the entity says published.
   */
  private async recordAnswer(
    attempt: PublishAttempt,
    entity: PublishableEntity,
    result: PublishResult,
  ): Promise<PublishEntityResult> {
    const { entityType, id } = entity;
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
      return receiptSaved
        ? { error: PUBLISH_SENT_UNRECORDED }
        : {
            error:
              "It was sent, but the delivery could not be recorded. Check the provider and do not send it again.",
            unconfirmed: true,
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
    // Marking it published also emits entity:updated, which the plugin routes
    // to the same preflight for status changes that bypass this executor (e.g.
    // direct system_update). Running it here too is deliberate: it guarantees
    // preflight for executor-driven publishes regardless of event delivery,
    // and the overlap is collapsed by the job dedupe key.
    await this.runPublishAssetPreflight(updated);

    // Read back as written: it may be a newer version with the publish
    // fields set on it.
    return {
      entity: publishableEntitySchema.parse(updated),
      result,
      ...publishedBefore(entity, attempt),
    };
  }

  public async publish(
    input: PublishEntityInput,
  ): Promise<PublishEntityResult> {
    const outcome = await this.publishOnce(input);
    // Skipped here only because a publish of it is already under way.
    if ("skipped" in outcome) return { error: PUBLISH_UNDER_WAY };
    if (!("error" in outcome)) this.deps.onPublished?.(outcome);
    return outcome;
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
    if ("error" in resolution) {
      if (resolution.unconfirmed) await this.sayUnconfirmed(input);
      return resolution;
    }

    const { entity } = resolution;
    if (input.sendAgain) {
      const again = await this.claimAgain(entity);
      if (!("release" in again)) return again;
      return this.askThenSend(input, entity, again).finally(again.release);
    }
    const held = await this.claim(entity);
    if (!("release" in held)) return held;
    return this.prepareAndSend(
      input,
      entity,
      held.attempt,
      stillWanted,
    ).finally(held.release);
  }

  /** Have an entry say what its attempt on record knows, if it does not yet. */
  private async sayUnconfirmed(input: PublishEntityInput): Promise<void> {
    const entity = await this.findPublishableEntity(
      input.entityType,
      input.id,
      input.slug,
    );
    const lost = entity && (await this.lostAttempt(entity));
    if (lost) await this.holdUnconfirmed(lost, entity);
  }

  /** The entry as an attempt names it, with where its type records a publish. */
  private attemptOf({
    entityType,
    id,
  }: PublishableEntity): Pick<
    PublishAttempt,
    "entityType" | "entityId" | "publishResultIdField" | "publishTimestampField"
  > {
    const { providerRegistry } = this.deps;
    const publishResultIdField =
      providerRegistry.getPublishResultIdField(entityType);
    const publishTimestampField =
      providerRegistry.getPublishTimestampField(entityType);
    return {
      entityType,
      entityId: id,
      ...(publishResultIdField ? { publishResultIdField } : {}),
      ...(publishTimestampField ? { publishTimestampField } : {}),
    };
  }

  /**
   * Put the attempt on record, or say why not. A provider call cannot be
   * taken back, so the attempt is on record before the publish is prepared
   * and stays until the entity says published.
   */
  private async claim(
    entity: PublishableEntity,
    stale?: PublishAttempt,
  ): Promise<HeldAttempt | PublishEntityResult | PublishEntitySkipped> {
    const { entityType, id } = entity;
    const held = await this.attempts.begin(this.attemptOf(entity), stale);
    if (held) return held;
    const kept = await this.attempts.get(entityType, id);
    // It ended between the two reads: try again.
    if (!kept) return this.claim(entity);
    if (this.attempts.isUnderWay(kept)) return underWay(kept);
    // Its owner stopped before it called the provider: nothing went out.
    if (publishAttemptMachine.can(attemptStateOf(kept), "takeOver"))
      return this.claim(entity, kept);
    // Its owner is gone, so this settles it: nothing is sent now.
    if (this.mayHaveGoneOut(kept)) return this.holdUnconfirmed(kept, entity);
    return (await this.settle(kept, entity)) ?? this.claim(entity);
  }

  /**
   * Put on record that an entry which may already have gone out is sent
   * again, over the attempt that left the doubt, if that is on record.
   */
  private async claimAgain(
    entity: PublishableEntity,
  ): Promise<
    | (HeldAttempt & { lost: PublishAttempt | undefined })
    | PublishEntityResult
    | PublishEntitySkipped
  > {
    const { entityType, id } = entity;
    const kept = await this.attempts.get(entityType, id);
    if (kept && this.attempts.isUnderWay(kept)) return underWay(kept);
    if (kept && !this.mayHaveGoneOut(kept)) {
      // Answered, it is published now. Given up before it was sent, it says
      // nothing of the time before it that is in doubt.
      const settled = await this.settle(kept, entity);
      return settled
        ? { ...settled, alreadySent: true }
        : this.claimAgain(entity);
    }
    const lost = kept && (await this.attempts.lose(kept));
    const held =
      kept && !lost
        ? undefined
        : await this.attempts.beginAgain(this.attemptOf(entity), lost);
    // What is on record changed between the reads: look again.
    return held ? { ...held, lost } : this.claimAgain(entity);
  }

  /**
   * Ask the provider whether the lost publish went out after all, where it
   * can tell, and send it again only when it does not say so.
   */
  private async askThenSend(
    input: PublishEntityInput,
    entity: PublishableEntity,
    { attempt, lost }: HeldAttempt & { lost: PublishAttempt | undefined },
  ): Promise<PublishEntityResult | PublishEntitySkipped> {
    const provider = this.deps.providerRegistry.get(input.entityType);
    const asked = lost && attemptInfo(lost);
    let found: PublishLookup = { outcome: "unknown" };
    try {
      if (asked && provider.findPublished)
        found = await provider.findPublished(asked, entity.metadata);
    } catch (error) {
      this.deps.context.logger.error("A provider did not say what it sent", {
        entityType: entity.entityType,
        entityId: entity.id,
        error: getErrorMessage(error),
      });
      await this.attempts.refuse(attempt);
      return PROVIDER_NOT_ASKED;
    }
    if (found.outcome === "sent") {
      const recorded = await this.recordAnswer(attempt, entity, found.result);
      return "error" in recorded
        ? recorded
        : { ...recorded, alreadySent: true };
    }
    if (found.outcome === "unknown")
      return this.prepareAndSend(input, entity, attempt);
    const cleared = await this.attempts.clearDoubt(attempt);
    if (!cleared) return underWay(attempt);
    return this.prepareAndSend(input, entity, cleared).catch(
      async (error: unknown) => {
        // Neither time went out: from here a retry may publish it.
        await stepPublication(this.deps.context, entity, "clearDoubt", {
          error: publishFailure(error),
        });
        throw error;
      },
    );
  }

  private async prepareAndSend(
    input: PublishEntityInput,
    entity: PublishableEntity,
    attempt: PublishAttempt,
    stillWanted?: () => Promise<PublishEntitySkipped | undefined>,
  ): Promise<PublishEntityResult | PublishEntitySkipped> {
    const provider = this.deps.providerRegistry.get(input.entityType);
    const ready = await this.prepare(input, entity, stillWanted).catch(
      // Nothing went out: a retry may publish it.
      (error: unknown) => this.notSent(attempt, error),
    );
    if (!("prepared" in ready)) {
      await this.attempts.refuse(attempt);
      return ready;
    }
    const sending = await this.attempts.sending(attempt);
    // Its lease lapsed and another process took the entry over.
    if (!sending) return underWay(attempt);
    const { bodyContent, imageData, documentData, videoData } = ready.prepared;
    return this.sendHeld(sending, entity, async () =>
      provider.publish(
        bodyContent,
        entity.metadata,
        imageData,
        documentData,
        videoData,
        attemptInfo(sending),
      ),
    );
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
    const current = await this.resolve(input, async ({ metadata }) =>
      publicationMachine.can(metadata.status, "publish") ||
      publicationMachine.can(metadata.status, "sendAgain")
        ? undefined
        : { error: "Entity is already published" },
    );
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
      const entity = await this.deps.context.entityService.getEntityRaw({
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

/**
 * Whether the entry, as it was before this publish, had been published: it
 * keeps the date of its first time through every correction.
 */
function publishedBefore(
  entity: BaseEntity,
  { publishTimestampField = "publishedAt" }: PublishAttempt,
): { republished?: true } {
  return typeof entity.metadata[publishTimestampField] === "string"
    ? { republished: true }
    : {};
}

/** Another publish of the entry is under way, here or in another process. */
function underWay(attempt: PublishAttempt): PublishEntitySkipped {
  return {
    skipped: `${attempt.entityType}:${attempt.entityId} is being published`,
    because: "under-way",
  };
}
