import type { DirectorySyncCore } from "../lib/sync-context";
import {
  type Tool,
  type ToolResult,
  type ToolContext,
  createTool,
  toolSuccess,
  toolError,
} from "@brains/sdk/internal/service-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import type { IDirectorySync, IGitSync } from "../types";
import type { DirectorySyncOperationStatusService } from "../lib/directory-sync-operation-status";
import { requestDirectorySync } from "../lib/request-directory-sync";
import { handleHistory, historyActionSchema } from "./history";

const directorySyncInputSchema = z.object({
  action: z
    .enum(["sync", "status"])
    .default("sync")
    .describe("Use sync for a refresh request and status for a status check"),
});

const gitDirectorySyncInputSchema = z.object({
  action: z
    .enum(["sync", "status", "history"])
    .default("sync")
    .describe(
      "Use sync for git/filesystem sync, status for a status check, and history only for entity history",
    ),
  full: z
    .boolean()
    .optional()
    .describe(
      "Sync only; true rescans every file instead of the changes since the last sync, for files an earlier sync skipped",
    ),
  entityType: z
    .string()
    .optional()
    .describe("History only; omit for sync and status"),
  id: z.string().optional().describe("History only; omit for sync and status"),
  sha: z
    .string()
    .optional()
    .describe("Optional history revision; omit for sync and status"),
  limit: z
    .number()
    .int()
    .positive()
    .optional()
    .default(10)
    .describe("History only; omit for sync and status"),
});

const directorySyncActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sync") }),
  z.object({ action: z.literal("status") }),
]);

const gitDirectorySyncActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sync"), full: z.boolean().optional() }),
  z.object({ action: z.literal("status") }),
  historyActionSchema,
]);

export function createDirectorySyncTools(
  directorySync: IDirectorySync,
  pluginContext: DirectorySyncCore,
  pluginId: string,
  gitSync?: IGitSync,
  operationStatus?: DirectorySyncOperationStatusService,
): Tool[] {
  const directoryTool = createTool(
    "directory",
    "sync",
    gitSync
      ? "Manage directory and git sync with an action discriminator. For requests such as 'sync with git', immediately call action=sync with no entityType, id, or sha; never ask for those fields because they apply only to action=history. Action=sync queues a git pull plus a scan of the brain's content directory; call it only when the user asks to sync, refresh, pull, or back up the content. A file attached in chat is not in the content directory: save it with system_create with source kind upload, and do not call this tool for it, neither to sync nor for status. For every sync or git status follow-up after action=sync, including a bare 'what is the status', immediately call action=status with no entity fields; a sync jobId is not a system_job_status batchId. Use action=history to read git version history for a specific entity."
      : "Manage the brain's content directory sync with an action discriminator. Call action=sync only when the user asks to sync, refresh, or import the content directory itself, such as 'refresh my content from the filesystem'. A file attached in chat is not in the content directory: save it with system_create with source kind upload, and do not call this tool for it, neither to sync nor for status. Immediately call action=status for directory sync status follow-ups, including a bare 'what is the status'.",
    gitSync ? gitDirectorySyncInputSchema : directorySyncInputSchema,
    async (input, context) => {
      const parsed = gitSync
        ? gitDirectorySyncActionSchema.parse(input)
        : directorySyncActionSchema.parse(input);

      if (parsed.action === "sync") {
        return handleSync({
          directorySync,
          pluginContext,
          pluginId,
          gitSync,
          operationStatus,
          context,
          full: "full" in parsed && parsed.full === true,
        });
      }

      if (parsed.action === "status") {
        return handleStatus(directorySync, gitSync, operationStatus);
      }

      if (!gitSync) {
        return toolError(
          "History is unavailable because git is not configured",
        );
      }

      return handleHistory(
        parsed,
        gitSync,
        pluginContext.entityService.fileExtension(parsed.entityType),
      );
    },
    {
      visibility: "admin",
      sideEffects: "external",
      cli: { name: "sync" },
    },
  );

  return [directoryTool];
}

async function handleSync(input: {
  directorySync: IDirectorySync;
  pluginContext: DirectorySyncCore;
  pluginId: string;
  gitSync?: IGitSync | undefined;
  operationStatus?: DirectorySyncOperationStatusService | undefined;
  context: ToolContext;
  full: boolean;
}): Promise<ToolResult> {
  try {
    const source = input.context.channelId
      ? `${input.context.interfaceType}:${input.context.channelId}`
      : `plugin:${input.pluginId}`;

    const result = await requestDirectorySync({
      context: input.pluginContext,
      directorySync: input.directorySync,
      source,
      interfaceType: input.context.interfaceType,
      channelId: input.context.channelId,
      toolContext: input.context,
      gitSync: input.gitSync,
      operationStatus: input.operationStatus,
      full: input.full,
    });

    if (result.gitPulled) {
      return toolSuccess(
        {
          jobId: result.jobId,
          status: result.status,
          gitPulled: true,
          ...(result.runId ? { runId: result.runId } : {}),
        },
        "Sync queued: git pull and filesystem scan will run in the background",
      );
    }

    if (result.status === "settled") {
      return toolSuccess(
        {
          gitPulled: false,
          ...(result.runId ? { runId: result.runId } : {}),
        },
        "No files to sync",
      );
    }

    return toolSuccess(
      {
        batchId: result.batchId,
        importOperations: result.importOperationsCount,
        totalFiles: result.totalFiles,
        gitPulled: false,
        ...(result.runId ? { runId: result.runId } : {}),
      },
      `Sync started: ${result.importOperationsCount} import jobs queued for ${result.totalFiles} files`,
    );
  } catch (error) {
    return toolError(getErrorMessage(error, "Sync failed"));
  }
}

async function handleStatus(
  directorySync: IDirectorySync,
  gitSync?: IGitSync,
  operationStatus?: DirectorySyncOperationStatusService,
): Promise<ToolResult> {
  try {
    const syncStatus = await directorySync.getStatus();

    const data: Record<string, unknown> = {
      syncPath: syncStatus.syncPath,
      lastSync: syncStatus.lastSync?.toISOString(),
      watching: syncStatus.watching,
    };

    // The import a start ran and what it could not import: a failed startup
    // import is otherwise visible only in the logs.
    if (operationStatus) {
      const snapshot = await operationStatus.getSnapshot();
      const startup = snapshot.lastStartupRun;
      data["lastStartupImport"] = startup
        ? {
            outcome: startup.outcome,
            startedAt: startup.startedAt,
            completedAt: startup.completedAt,
            summary: startup.summary,
            imported: startup.imported,
            failed: startup.failed,
            quarantined: startup.quarantined,
          }
        : null;
      data["issues"] = snapshot.issues.map((issue) => ({
        kind: issue.kind,
        ...(issue.path ? { path: issue.path } : {}),
        message: issue.message,
        occurredAt: issue.occurredAt,
      }));
    }

    if (!gitSync) {
      data["git"] = { configured: false };
    } else {
      const gitStatus = await gitSync.getStatus();
      data["git"] = {
        isRepo: gitStatus.isRepo,
        branch: gitStatus.branch,
        hasChanges: gitStatus.hasChanges,
        ahead: gitStatus.ahead,
        behind: gitStatus.behind,
        remote: gitStatus.remote,
      };
    }

    return toolSuccess(data);
  } catch (error) {
    return toolError(getErrorMessage(error, "Status check failed"));
  }
}
