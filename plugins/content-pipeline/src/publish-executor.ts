import { internalFullScope } from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { PublishResult } from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import type { ProviderRegistry } from "./provider-registry";
import {
  publishableEntitySchema,
  type PublishableEntity,
} from "./schemas/publishable";
import { preparePublishContent } from "./tools/publish-content";
import { recordSentPublish } from "./publish-state-updater";
import {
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

/** The entry was left alone: it is no longer waiting to be published. */
export interface PublishEntitySkipped {
  skipped: string;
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
   * or may not have gone out: it is returned, for its owner to be told.
   */
  settleInterrupted(): Promise<Array<{ entityType: string; entityId: string }>>;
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

    if (
      input.expectedContentHash !== undefined &&
      entity.contentHash !== input.expectedContentHash
    ) {
      return { error: PUBLICATION_CHANGED };
    }

    if (entity.metadata.status === "published") {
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
    const entity = await this.findPublishableEntity(
      input.entityType,
      input.id,
      input.slug,
    );
    if (entity && entity.metadata.status !== "queued") {
      return {
        skipped: `${input.entityType}:${entity.id} is ${entity.metadata.status}, not queued`,
      };
    }
    // Another process of the brain may be publishing it: that is its turn.
    const kept = entity
      ? await this.attempts.get(input.entityType, entity.id)
      : undefined;
    if (kept && this.attempts.isUnderWay(kept)) {
      return {
        skipped: `${input.entityType}:${kept.entityId} is being published`,
      };
    }
    return this.publish(input);
  }

  public async settleInterrupted(): Promise<
    Array<{ entityType: string; entityId: string }>
  > {
    const gone = (await this.attempts.list()).filter(
      (attempt) => !this.attempts.isUnderWay(attempt),
    );
    const interrupted = await Promise.all(
      gone.map(async (attempt) => {
        const entity = await this.deps.context.entityService.getEntity({
          entityType: attempt.entityType,
          id: attempt.entityId,
          visibilityScope: internalFullScope("interrupted publish bookkeeping"),
        });
        const settled = await this.settle(attempt, entity);
        if (settled !== undefined || !entity) return [];
        return entity.metadata["status"] === "published" ? [] : [attempt];
      }),
    );
    return interrupted
      .flat()
      .map(({ entityType, entityId }) => ({ entityType, entityId }));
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
      await this.attempts.clear(attempt.entityType, attempt.entityId);
      return undefined;
    }
    const recorded =
      entity.metadata["status"] === "published"
        ? entity
        : await recordSentPublish(this.deps.context, entity, attempt, result);
    await this.attempts.clear(attempt.entityType, attempt.entityId);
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
      await this.attempts.clear(entityType, id);
      throw error;
    });
    try {
      await this.attempts.sent(attempt, result);
      const updated = await recordSentPublish(
        this.deps.context,
        entity,
        attempt,
        result,
      );
      await this.attempts.clear(entityType, id);
      return { updated, result };
    } catch (error) {
      // Why is for the log: it can name hosts and credentials.
      this.deps.context.logger.error("A sent publish could not be recorded", {
        entityType,
        entityId: id,
        resultId: result.id,
        error: getErrorMessage(error),
      });
      return { error: PUBLISH_SENT_UNRECORDED };
    }
  }

  public async publish(
    input: PublishEntityInput,
  ): Promise<PublishEntityResult> {
    const resolution = await this.resolveCandidate(input);
    if ("error" in resolution) return resolution;

    const { entity } = resolution;
    const { entityType } = input;
    const kept = await this.attempts.get(entityType, entity.id);
    if (kept) {
      if (this.attempts.isUnderWay(kept)) return { error: PUBLISH_UNDER_WAY };
      // Its owner is gone, so this settles it: nothing is sent now.
      const settled = await this.settle(kept, entity);
      return settled ?? { error: PUBLISH_INTERRUPTED };
    }

    const provider = this.deps.providerRegistry.get(entityType);
    const { bodyContent, imageData, documentData, videoData } =
      await preparePublishContent(this.deps.context, entity);

    const publishResultIdField =
      this.deps.providerRegistry.getPublishResultIdField(entityType);
    const publishTimestampField =
      this.deps.providerRegistry.getPublishTimestampField(entityType);
    // A provider call cannot be taken back, so the attempt is on record
    // before it and stays until the entity says published.
    const held = await this.attempts.begin({
      entityType,
      entityId: entity.id,
      ...(publishResultIdField ? { publishResultIdField } : {}),
      ...(publishTimestampField ? { publishTimestampField } : {}),
    });
    if (!held) return { error: PUBLISH_UNDER_WAY };
    const sent = await this.sendHeld(held.attempt, entity, () =>
      provider.publish(
        bodyContent,
        entity.metadata,
        imageData,
        documentData,
        videoData,
      ),
    ).finally(held.release);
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
  ): Promise<PublishableEntity | null> {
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
      return entity ? publishableEntitySchema.parse(entity) : null;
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
    const [entity] = entities.map((found) =>
      publishableEntitySchema.parse(found),
    );
    return entity ?? null;
  }
}
