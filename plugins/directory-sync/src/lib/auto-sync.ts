import type { DirectorySyncContext, DirectorySyncCore } from "./sync-context";
import { createId } from "@brains/utils/id";
import {
  entityCreatedChannel,
  entityDeletedChannel,
  entityRenamedChannel,
  entityUpdatedChannel,
} from "@brains/sdk/internal/service-runtime";
import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import type { RetryScope } from "@brains/utils/retry-backoff";
import type { DirectorySync } from "./directory-sync";
import type { DirectorySyncConfig, JobRequest } from "../types";
import type { DirectorySyncOperationStatusService } from "./directory-sync-operation-status";
import { getErrorMessage } from "@brains/utils/error";

const jobDataSchema = z.record(z.string(), z.unknown());

/**
 * Wake the durable export on every entity change in the runtime, including
 * those the worker makes (entity:created, entity:updated, entity:deleted).
 */
export function setupAutoSync(
  context: DirectorySyncContext,
  scheduleDurableExport: () => void,
  logger: Logger,
  entityTypes: DirectorySyncConfig["entityTypes"],
  _operationStatus?: DirectorySyncOperationStatusService,
): void {
  for (const event of [
    entityCreatedChannel,
    entityUpdatedChannel,
    entityDeletedChannel,
    // A rename is in the outbox as its old file's removal and its new one.
    entityRenamedChannel,
  ]) {
    context.runtime.listen(
      event,
      () => {
        // The event is only a wake-up. The mutation itself is already durable
        // in Entity Service's export outbox, so losing this delivery loses no
        // work.
        scheduleDurableExport();
      },
      { mode: "observe" },
    );
  }

  logger.debug("Setup durable entity-export wakeups", { entityTypes });
}

/**
 * Hook the DirectorySync file-watcher callback to the job queue so that
 * filesystem changes detected by the watcher are processed as jobs.
 *
 * A watched change is seen once, so a change the queue refuses (another
 * process holding its write lock) is kept: `retries`, owned by this sync
 * generation, enqueues it again until the queue admits it. The callback then
 * resolves undefined, and the run stays open until the retry settles.
 */
export function setupFileWatcher(
  context: DirectorySyncCore,
  directorySync: Pick<DirectorySync, "setJobQueueCallback">,
  syncPath: string,
  operationStatus:
    | Pick<
        DirectorySyncOperationStatusService,
        "startRun" | "attachBatch" | "failRun"
      >
    | undefined,
  retries: RetryScope,
): void {
  directorySync.setJobQueueCallback(async (job: JobRequest) => {
    const operations = [
      {
        type: job.type,
        data: jobDataSchema.parse(job.data),
      },
    ];
    // Tracking is optional. A failed status write must not lose the only
    // notification of a change, or replay work the queue already accepted.
    let runId: string | undefined;
    try {
      runId = await operationStatus?.startRun("watcher", "importing");
    } catch (error) {
      context.logger.warn("Could not track a watched file change", { error });
    }
    const rootJobId = createId();
    const enqueue = async (): Promise<string> => {
      const batchId = await context.jobs.enqueueBatch(operations, {
        priority: 5,
        source: "directory-sync-watcher",
        rootJobId,
        metadata: {
          operationType: "file_operations",
          operationTarget: syncPath,
          pluginId: "directory-sync",
        },
      });
      if (runId && operationStatus) {
        await retries.run(
          () => operationStatus.attachBatch(runId, batchId),
          "record the watched batch",
        );
      }
      return batchId;
    };
    const failRun = async (error: unknown): Promise<void> => {
      if (!runId) return;
      await operationStatus?.failRun(
        runId,
        getErrorMessage(error, "Watcher import failed"),
        "import",
      );
    };

    try {
      return await enqueue();
    } catch (error) {
      void retries
        .retry(enqueue, error, `queue a watched ${job.type}`)
        .then(async (outcome) => {
          if (outcome.kind !== "succeeded") await failRun(error);
        })
        .catch((failure: unknown) => {
          // Recording the stopped run is best effort; the change itself was
          // already retried as far as this generation lived.
          context.logger.warn("Failed to record a stopped watcher run", {
            error: failure,
          });
        });
      return undefined;
    }
  });
}
