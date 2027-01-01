import {
  generateReportFailureContract,
  generateReportSuccessContract,
  publishAssetRegisterContract,
  publishCompletedChannel,
  publishFailedChannel,
  publishRegisterContract,
  publishRequestContract,
  SdkError,
  type PublishRequest,
  type PublishRequestResponse,
  type GenerateReportFailurePayload,
  type GenerateReportSuccessPayload,
  type PublishAssetDefinition,
} from "@brains/contracts";
import type { z } from "@brains/utils/zod";
import { getErrorMessage } from "@brains/utils/error";
import { truncateText } from "@brains/utils/string-utils";
import {
  entityCreatedChannel,
  entityUpdatedChannel,
  type EntityChangePayload,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { Logger } from "@brains/utils/logger";
import type { PublicationQueueService } from "../publication-queue-service";
import {
  PUBLISH_FAILED,
  type PublishEntityExecutor,
} from "../publish-executor";
import {
  publishableMetadataSchema,
  type PublishableMetadata,
} from "../schemas/publishable";
import type { ProviderRegistry } from "../provider-registry";
import type { PublishAssetRegistry } from "../publish-assets";
import type { PublishAssetPreflight } from "../publish-asset-preflight";
import type { PipelineContext } from "./pipeline-context";

/** How the package answers and hears the bus, as its class did. */
export type PipelineBus = Pick<ServiceRuntime, "answer" | "listen">;

export interface MessageHandlerDeps {
  publishExecutor: PublishEntityExecutor;
  publicationQueueService: PublicationQueueService;
  providerRegistry: ProviderRegistry;
  publishAssetRegistry: PublishAssetRegistry;
  publishAssetPreflight: PublishAssetPreflight;
  logger: Logger;
}

/**
 * Subscribe to all publish and generation messages on the message bus.
 */
export function subscribeToMessages(
  bus: PipelineBus,
  context: PipelineContext,
  deps: MessageHandlerDeps,
): void {
  subscribeToPublishMessages(bus, context, deps);
  subscribeToGenerationMessages(bus, deps);
  subscribeToPublishAssetMessages(bus, deps);
  subscribeToEntityChangeMessages(bus, context, deps);
}

/**
 * Publish an entry now for a person who chose to, somewhere that asked them
 * itself. What may be published and by whom is decided here, as for the
 * publish action; why not, when not, is the person's to read.
 */
async function handlePublishRequest(
  context: PipelineContext,
  deps: MessageHandlerDeps,
  request: PublishRequest,
): Promise<PublishRequestResponse> {
  const refused = (reason: string, cause?: unknown): SdkError =>
    new SdkError("conflict", {
      publicMessage: truncateText(reason, 300),
      cause,
    });
  // The publish action in chat is an admin's tool; this is that action.
  if (request.permissionLevel !== "admin") {
    throw new SdkError("permission_denied", {
      publicMessage: "Only an admin publishes from here.",
    });
  }
  try {
    context.permissions.assertEntityActionAllowed(
      request.entityType,
      "publish",
      { userPermissionLevel: request.permissionLevel },
    );
  } catch (error) {
    throw new SdkError("permission_denied", {
      publicMessage: truncateText(
        getErrorMessage(error, "You may not publish this"),
        300,
      ),
      cause: error,
    });
  }
  const outcome = await deps.publishExecutor
    .publish({ entityType: request.entityType, id: request.id })
    .catch((error: unknown) => {
      // What a provider threw is for the log, not for the asker: it can
      // name hosts and credentials.
      deps.logger.error("A requested publish failed", {
        entityType: request.entityType,
        id: request.id,
        error: getErrorMessage(error),
      });
      throw refused(PUBLISH_FAILED, error);
    });
  if ("error" in outcome) throw refused(outcome.error);
  const { url } = outcome.result;
  return { published: true, ...(url !== undefined && { url }) };
}

function subscribeToPublishMessages(
  bus: PipelineBus,
  context: PipelineContext,
  deps: MessageHandlerDeps,
): void {
  bus.answer(publishRegisterContract, async ({ request }) =>
    handleRegister(deps, request),
  );
  bus.answer(publishRequestContract, async ({ request }) =>
    handlePublishRequest(context, deps, request),
  );

  bus.listen(
    publishCompletedChannel,
    async ({ payload }) => {
      await deps.publicationQueueService.complete(
        payload.entityType,
        payload.entityId,
      );
    },
    { mode: "subscribe" },
  );

  bus.listen(
    publishFailedChannel,
    async ({ payload }) => {
      await deps.publicationQueueService.fail(
        payload.entityType,
        payload.entityId,
        payload.error,
      );
    },
    { mode: "subscribe" },
  );

  deps.logger.debug("Subscribed to publish messages");
}

function subscribeToGenerationMessages(
  bus: PipelineBus,
  deps: MessageHandlerDeps,
): void {
  bus.answer(
    generateReportSuccessContract,
    async ({ request }) => handleGenerationCompleted(deps, request),
    { everyProcess: true },
  );

  bus.answer(
    generateReportFailureContract,
    async ({ request }) => handleGenerationFailed(deps, request),
    { everyProcess: true },
  );

  deps.logger.debug("Subscribed to generation messages");
}

function subscribeToPublishAssetMessages(
  bus: PipelineBus,
  deps: MessageHandlerDeps,
): void {
  bus.answer(publishAssetRegisterContract, async ({ request }) =>
    handlePublishAssetRegister(deps, request),
  );

  deps.logger.debug("Subscribed to publish asset messages");
}

function subscribeToEntityChangeMessages(
  bus: PipelineBus,
  context: PipelineContext,
  deps: MessageHandlerDeps,
): void {
  const handlerFor =
    (change: "created" | "updated") =>
    async ({
      payload,
    }: {
      readonly payload: EntityChangePayload;
    }): Promise<void> => {
      releaseFromQueue(deps, payload);
      admitToQueue(deps, payload, change);
      await handleEntityChange(context, deps, payload);
    };

  // Observed: an entity the worker publishes needs its assets too, and one
  // it generates as queued needs its place in this process's queue.
  bus.listen(entityCreatedChannel, handlerFor("created"), { mode: "observe" });
  bus.listen(entityUpdatedChannel, handlerFor("updated"), { mode: "observe" });

  deps.logger.debug("Subscribed to entity change messages for publish assets");
}

async function handleRegister(
  deps: MessageHandlerDeps,
  registration: z.output<typeof publishRegisterContract.schema>,
): Promise<void> {
  const { entityType, provider, config } = registration;
  if (!provider) return;
  try {
    deps.providerRegistry.register(entityType, provider, config);
  } catch (error) {
    const errorMessage = getErrorMessage(error);
    deps.logger.error(`Failed to register provider: ${errorMessage}`);
    throw error;
  }
  deps.logger.info(`Registered provider for entity type: ${entityType}`, {
    providerName: provider.name,
    executionMode: deps.providerRegistry.getExecutionMode(entityType),
  });
}

async function handlePublishAssetRegister(
  deps: MessageHandlerDeps,
  definition: PublishAssetDefinition,
): Promise<void> {
  deps.publishAssetRegistry.register(definition);
  deps.logger.info("Registered publish asset", {
    entityType: definition.entityType,
    attachmentType: definition.attachmentType,
    mediaEntityType: definition.mediaEntityType,
  });
}

/**
 * An entity that left queued by any route (an edit, a form, its file) leaves
 * the queue with it. Not awaited: the queue's own status writes raise this
 * event from inside the turn the release waits for.
 */
function releaseFromQueue(
  deps: MessageHandlerDeps,
  payload: EntityChangePayload,
): void {
  void deps.publicationQueueService
    .releaseIfNotQueued(payload.entityType, payload.entityId)
    .catch((error: unknown) => {
      deps.logger.warn("Failed to release a changed entity from the queue", {
        entityType: payload.entityType,
        entityId: payload.entityId,
        error: getErrorMessage(error),
      });
    });
}

/**
 * An entity that became queued by any route besides the queue's own requests
 * gets its place now, so the next start never mistakes it for one whose
 * record was lost. Not awaited, as a release is not.
 */
function admitToQueue(
  deps: MessageHandlerDeps,
  payload: EntityChangePayload,
  change: "created" | "updated",
): void {
  if (!deps.providerRegistry.has(payload.entityType)) return;
  if (payload.entity?.metadata["status"] !== "queued") return;
  // An update with no prior fields is a projection's write, not a move.
  if (
    change === "updated" &&
    (payload.previousMetadata === undefined ||
      payload.previousMetadata["status"] === "queued")
  )
    return;
  void deps.publicationQueueService
    .admitQueued(payload.entityType, payload.entityId, {
      arrivedQueued: change === "created",
    })
    .catch((error: unknown) => {
      deps.logger.warn("Failed to admit a queued entity to the queue", {
        entityType: payload.entityType,
        entityId: payload.entityId,
        error: getErrorMessage(error),
      });
    });
}

async function handleEntityChange(
  context: PipelineContext,
  deps: MessageHandlerDeps,
  payload: EntityChangePayload,
): Promise<{ success: boolean }> {
  try {
    if (deps.publishAssetRegistry.list(payload.entityType).length === 0) {
      return { success: true };
    }

    const entity =
      payload.entity ??
      (await context.entityService.getEntityRaw({
        entityType: payload.entityType,
        id: payload.entityId,
      }));
    if (!isPublishedEntity(entity)) {
      return { success: true };
    }

    await deps.publishAssetPreflight.ensureOrRetry(entity);
    return { success: true };
  } catch (error) {
    deps.logger.warn("Failed to run publish asset preflight for entity event", {
      entityType: payload.entityType,
      entityId: payload.entityId,
      error: getErrorMessage(error),
    });
    return { success: false };
  }
}

function isPublishedEntity(
  entity: BaseEntity | null | undefined,
): entity is BaseEntity<PublishableMetadata & { status: "published" }> {
  if (!entity) return false;
  const parsed = publishableMetadataSchema.safeParse(entity.metadata);
  return parsed.success && parsed.data.status === "published";
}

async function handleGenerationCompleted(
  deps: MessageHandlerDeps,
  report: GenerateReportSuccessPayload,
): Promise<void> {
  const { entityType, entityId } = report;
  deps.logger.info("Generation completed", { entityType, entityId });
}

async function handleGenerationFailed(
  deps: MessageHandlerDeps,
  report: GenerateReportFailurePayload,
): Promise<void> {
  const { entityType, error } = report;
  deps.logger.warn("Generation failed", { entityType, error });
}
