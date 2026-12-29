import type { DirectorySyncCore } from "./sync-context";
import type { ToolContext } from "@brains/sdk/internal/service-runtime";
import type { BatchResult, IDirectorySync, IGitSync } from "../types";
import type { DirectorySyncOperationStatusService } from "./directory-sync-operation-status";
import { getErrorMessage } from "@brains/utils/error";

export type DirectorySyncRequestResult =
  | {
      runId?: string | undefined;
      gitPulled: true;
      jobId: string;
      status: "queued";
    }
  | ({
      runId?: string | undefined;
      gitPulled: false;
      status: "queued";
    } & BatchResult)
  | {
      runId?: string | undefined;
      gitPulled: false;
      status: "settled";
    };

export interface RequestDirectorySyncOptions {
  context: DirectorySyncCore;
  directorySync: IDirectorySync;
  source: string;
  interfaceType?: string | undefined;
  channelId?: string | undefined;
  toolContext?: ToolContext | undefined;
  gitSync?: IGitSync | undefined;
  operationStatus?: DirectorySyncOperationStatusService | undefined;
  /** Git only: rescan every file, not the changes since the checkpoint. */
  full?: boolean | undefined;
}

/** Shared manual sync request path used by tools and the Studio workspace. */
export async function requestDirectorySync(
  options: RequestDirectorySyncOptions,
): Promise<DirectorySyncRequestResult> {
  const remote = options.gitSync?.hasRemote() ?? false;
  const runId = await options.operationStatus?.startRun(
    "manual",
    remote ? "pulling" : "scanning",
  );

  try {
    if (remote) {
      const jobId = await options.context.jobs.enqueue({
        type: "sync-request",
        data: {
          source: options.source,
          runId,
          interfaceType: options.interfaceType,
          channelId: options.channelId,
          readers: options.toolContext?.readers,
          ...(options.full ? { full: true } : {}),
        },
        ...(options.toolContext ? { toolContext: options.toolContext } : {}),
      });
      if (runId) await options.operationStatus?.attachJob(runId, jobId);
      return {
        ...(runId ? { runId } : {}),
        gitPulled: true,
        jobId,
        status: "queued",
      };
    }

    // Local history keeps what the files held before the scan imports them.
    await options.gitSync?.commit();
    await options.directorySync.settleMovedFiles();
    const result = await options.directorySync.queueSyncBatch(
      options.context,
      options.source,
      {
        interfaceType: options.interfaceType,
        channelId: options.channelId,
        readers: options.toolContext?.readers,
      },
    );

    if (!result) {
      if (runId) {
        await options.operationStatus?.completeRun(runId, "No files to sync");
      }
      return {
        ...(runId ? { runId } : {}),
        gitPulled: false,
        status: "settled",
      };
    }

    if (runId) {
      await options.operationStatus?.attachBatch(runId, result.batchId);
    }
    return {
      ...(runId ? { runId } : {}),
      ...result,
      gitPulled: false,
      status: "queued",
    };
  } catch (error) {
    if (runId) {
      await options.operationStatus?.failRun(
        runId,
        getErrorMessage(error, "Sync request failed"),
        remote ? "git" : "source",
      );
    }
    throw error;
  }
}
