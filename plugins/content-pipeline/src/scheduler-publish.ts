import { getErrorMessage } from "@brains/utils/error";
/**
 * Scheduler publish helpers - extracted from ContentScheduler
 *
 * Contains the provider publishing execution logic.
 */

import type { SchedulerMessagePublisher } from "./types/scheduler";
import type { QueueEntry } from "./queue-manager";
import type { RetryTracker } from "./retry-tracker";
import {
  PUBLISH_FAILED,
  PUBLISH_INTERRUPTED,
  type PublishEntityExecutor,
} from "./publish-executor";
import type { Logger } from "@brains/utils/logger";
import type { PublishSuccessEvent } from "./types/scheduler";
import {
  publishCompletedChannel,
  publishFailedChannel,
  type PublishCompletedPayload,
  type PublishFailedPayload,
} from "@brains/contracts";

export interface PublishDeps {
  retryTracker: RetryTracker;
  messageBus?: SchedulerMessagePublisher | undefined;
  logger?: Logger | undefined;
  publishExecutor?:
    | (Pick<PublishEntityExecutor, "publishQueued"> &
        Partial<Pick<PublishEntityExecutor, "settleInterrupted">>)
    | undefined;
  onPublish?: ((event: PublishSuccessEvent) => void) | undefined;
  onFailed?: ((event: PublishFailedPayload) => void) | undefined;
}

/**
 * Execute publishing for a queued entry through the shared publish executor.
 */
export async function executeWithProvider(
  entry: QueueEntry,
  deps: Pick<
    PublishDeps,
    | "retryTracker"
    | "publishExecutor"
    | "messageBus"
    | "onPublish"
    | "onFailed"
    | "logger"
  >,
): Promise<void> {
  if (!deps.publishExecutor) {
    deps.onFailed?.({
      entityType: entry.entityType,
      entityId: entry.entityId,
      error: "Publish executor not configured",
      retryCount: 0,
      willRetry: false,
    });
    return;
  }

  await executeWithPublishExecutor(entry, deps);
}

async function executeWithPublishExecutor(
  entry: QueueEntry,
  deps: Pick<
    PublishDeps,
    | "publishExecutor"
    | "retryTracker"
    | "messageBus"
    | "onPublish"
    | "onFailed"
    | "logger"
  >,
): Promise<void> {
  if (!deps.publishExecutor) return;

  try {
    const publishResult = await deps.publishExecutor.publishQueued({
      entityType: entry.entityType,
      id: entry.entityId,
    });

    // No longer queued: its entry is dropped, and nothing is announced.
    if ("skipped" in publishResult) return;

    if ("error" in publishResult) {
      await announceFailed(deps, {
        entityType: entry.entityType,
        entityId: entry.entityId,
        error: publishResult.error,
        retryCount: 0,
        willRetry: false,
      });
      return;
    }

    sendPublishCompleted(
      entry.entityType,
      entry.entityId,
      publishResult.result,
      deps,
    );
  } catch (error) {
    const errorMessage = getErrorMessage(error);

    deps.retryTracker.recordFailure(entry.entityId, errorMessage);
    const retryInfo = deps.retryTracker.getRetryInfo(entry.entityId);

    // What a provider threw is for the log, not for the Failed column: it
    // can name hosts and credentials. A person reads what a direct publish
    // that threw would tell them.
    deps.logger?.error("A scheduled publish failed", {
      entityType: entry.entityType,
      entityId: entry.entityId,
      error: errorMessage,
    });
    // A throw fails the entry as a returned error does: its queue entry is
    // gone already, so unannounced it would stay queued and publish again,
    // unasked, when the brain next starts.
    await announceFailed(deps, {
      entityType: entry.entityType,
      entityId: entry.entityId,
      error: PUBLISH_FAILED,
      retryCount: retryInfo?.retryCount ?? 1,
      willRetry: false,
    });
  }
}

/**
 * Settle the publishes a stopped process left under way, and fail each one
 * that may have gone out, so its owner decides whether to send it again.
 */
export async function settleInterruptedPublishes(
  deps: Pick<PublishDeps, "publishExecutor" | "messageBus" | "onFailed">,
): Promise<void> {
  const interrupted = (await deps.publishExecutor?.settleInterrupted?.()) ?? [];
  await Promise.all(
    interrupted.map((attempt) =>
      announceFailed(deps, {
        ...attempt,
        error: PUBLISH_INTERRUPTED,
        retryCount: 0,
        willRetry: false,
      }),
    ),
  );
}

async function announceFailed(
  deps: Pick<PublishDeps, "messageBus" | "onFailed">,
  event: PublishFailedPayload,
): Promise<void> {
  if (deps.messageBus) {
    await deps.messageBus.broadcast(publishFailedChannel, event);
  }
  deps.onFailed?.(event);
}

/**
 * Report successful publish via message bus
 */
export function sendPublishCompleted(
  entityType: string,
  entityId: string,
  result: PublishSuccessEvent["result"],
  deps: Pick<PublishDeps, "retryTracker" | "messageBus" | "onPublish">,
): void {
  deps.retryTracker.clearRetries(entityId);

  if (deps.messageBus) {
    const payload: PublishCompletedPayload = { entityType, entityId, result };
    void deps.messageBus.broadcast(publishCompletedChannel, payload);
  }

  deps.onPublish?.({ entityType, entityId, result });
}

/**
 * Report failed publish via message bus
 */
export function sendPublishFailed(
  entityType: string,
  entityId: string,
  error: string,
  deps: Pick<PublishDeps, "retryTracker" | "messageBus" | "onFailed">,
): void {
  deps.retryTracker.recordFailure(entityId, error);
  const retryInfo = deps.retryTracker.getRetryInfo(entityId);

  const event: PublishFailedPayload = {
    entityType,
    entityId,
    error,
    retryCount: retryInfo?.retryCount ?? 1,
    willRetry: false,
  };

  if (deps.messageBus) {
    void deps.messageBus.broadcast(publishFailedChannel, event);
  }

  deps.onFailed?.(event);
}
