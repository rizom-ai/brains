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
import { markEntityPublished } from "./publish-state-updater";
import {
  missingPublishFields,
  publishRequirementMessage,
} from "./publish-requirements";
import type { PipelineContext } from "./lib/pipeline-context";

export interface PublishEntityInput {
  entityType: string;
  id?: string | undefined;
  slug?: string | undefined;
}

export interface PublishEntitySuccess {
  entity: PublishableEntity;
  result: PublishResult;
}

export interface PublishEntityError {
  error: string;
}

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
  constructor(deps: PublishExecutorDeps) {
    this.deps = deps;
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
    return this.publish(input);
  }

  public async publish(
    input: PublishEntityInput,
  ): Promise<PublishEntityResult> {
    const resolution = await this.resolveCandidate(input);
    if ("error" in resolution) return resolution;

    const { entity } = resolution;
    const { entityType } = input;
    const provider = this.deps.providerRegistry.get(entityType);
    const { bodyContent, imageData, documentData, videoData } =
      await preparePublishContent(this.deps.context, entity);

    const result = await provider.publish(
      bodyContent,
      entity.metadata,
      imageData,
      documentData,
      videoData,
    );
    const publishResultIdField =
      this.deps.providerRegistry.getPublishResultIdField(entityType);
    const publishTimestampField =
      this.deps.providerRegistry.getPublishTimestampField(entityType);
    const updated = await markEntityPublished(
      this.deps.context,
      entity,
      result,
      {
        ...(publishResultIdField ? { publishResultIdField } : {}),
        ...(publishTimestampField ? { publishTimestampField } : {}),
      },
    );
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
