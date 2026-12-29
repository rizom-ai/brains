import { getErrorMessage } from "@brains/utils/error";
/**
 * Scheduler publish helpers - extracted from ContentScheduler
 *
 * Contains the provider publishing execution logic.
 */

import type { SchedulerMessagePublisher } from "./types/scheduler";
import type { QueueEntry, UnrecordedFailure } from "./queue-manager";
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
 * How an entry's turn went: it is over, or another publish of the entry is
 * under way and its outcome decides whether the entry gets another turn.
 */
export type TurnOutcome = "ended" | "under-way";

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
): Promise<TurnOutcome> {
  if (!deps.publishExecutor) {
    deps.onFailed?.({
      entityType: entry.entityType,
      entityId: entry.entityId,
      error: "Publish executor not configured",
      retryCount: 0,
      willRetry: false,
    });
    return "ended";
  }

  try {
    const publishResult = await deps.publishExecutor.publishQueued({
      entityType: entry.entityType,
      id: entry.entityId,
    });

    // No longer queued, or already being published: nothing is announced.
    if ("skipped" in publishResult)
      return publishResult.because === "under-way" ? "under-way" : "ended";

    if ("error" in publishResult) {
      await announceFailed(deps, {
        entityType: entry.entityType,
        entityId: entry.entityId,
        error: publishResult.error,
        retryCount: 0,
        willRetry: false,
      });
      // Failed now, its interrupted attempt has nothing left to hold back.
      if (publishResult.error === PUBLISH_INTERRUPTED)
        await settleInterruptedPublishes(deps);
      return "ended";
    }

    sendPublishCompleted(
      entry.entityType,
      entry.entityId,
      publishResult.result,
      deps,
    );
    return "ended";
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
    // A throw fails the entry as a returned error does: unannounced, it
    // would stay queued and publish again, unasked.
    await announceFailed(deps, {
      entityType: entry.entityType,
      entityId: entry.entityId,
      error: PUBLISH_FAILED,
      retryCount: retryInfo?.retryCount ?? 1,
      willRetry: false,
    });
    return "ended";
  }
}

/** Fail again each entry whose failure could not be recorded before. */
export async function announceUnrecordedFailures(
  failures: UnrecordedFailure[],
  deps: Pick<PublishDeps, "messageBus" | "onFailed">,
): Promise<void> {
  await Promise.all(
    failures.map((failure) =>
      announceFailed(deps, { ...failure, retryCount: 0, willRetry: false }),
    ),
  );
}

/**
 * Settle the publishes a stopped process left under way, and fail each one
 * that may have gone out, so its owner decides whether to send it again.
 */
export async function settleInterruptedPublishes(
  deps: Pick<PublishDeps, "publishExecutor" | "messageBus" | "onFailed">,
): Promise<void> {
  await deps.publishExecutor?.settleInterrupted?.((entry) =>
    announceFailed(deps, {
      ...entry,
      error: PUBLISH_INTERRUPTED,
      retryCount: 0,
      willRetry: false,
    }),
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
