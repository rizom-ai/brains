import {
  defineAction,
  defineRead,
  SdkError,
  type ActionDefinition,
  type OperatorCaller,
  type ReadDefinition,
} from "@brains/sdk/services";
import {
  brainsBehind,
  notePeerContent,
  type ToolContext,
} from "@brains/sdk/internal/service-runtime";
import { readFromBrains, UNNAMED_BRAIN } from "@brains/contracts";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import type { IDirectorySync, IGitSync } from "../types";
import type { DirectorySyncOperationStatusService } from "./directory-sync-operation-status";
import { requestDirectorySync } from "./request-directory-sync";
import { leftOutFiles } from "./left-out-files";
import { notConnectedReason } from "./git-connect-refusal";
import type { DirectorySyncCore } from "./sync-context";
import { buildEntityPath, containmentOf } from "./entity-paths";

/**
 * Directory sync as the agent and Studio use it: the sync it runs, and the
 * status and entity history it answers. One declared action serves the
 * agent's act tool and Studio's Sync now.
 */

const syncInput: z.ZodObject<{ full: z.ZodOptional<z.ZodBoolean> }> = z.object({
  full: z
    .boolean()
    .optional()
    .describe(
      "Git only; true rescans every file instead of the changes since the last sync, for files an earlier sync skipped",
    ),
});

const syncOutput: z.ZodObject<{
  accepted: z.ZodBoolean;
  status: z.ZodString;
  runId: z.ZodOptional<z.ZodString>;
  jobId: z.ZodOptional<z.ZodString>;
  batchId: z.ZodOptional<z.ZodString>;
}> = z.object({
  accepted: z.boolean(),
  status: z.string().min(1),
  runId: z.string().min(1).optional(),
  jobId: z.string().min(1).optional(),
  batchId: z.string().min(1).optional(),
});

export const syncAction: ActionDefinition<
  "sync",
  typeof syncInput,
  typeof syncOutput
> = defineAction({
  name: "sync",
  description:
    "Sync the brain's content directory: with a git remote, a pull plus a scan of the checkout; without, a scan of the directory. Only when the user asks to sync, refresh, pull, import or back up the content. Its status follow-ups go to directory-sync_status; a sync's jobId is not a system_job_status batchId.",
  permission: "admin",
  input: syncInput,
  output: syncOutput,
});

const statusOutput: z.ZodObject<{
  syncPath: z.ZodString;
  lastSync: z.ZodOptional<z.ZodString>;
  watching: z.ZodBoolean;
  lastStartupImport: z.ZodOptional<z.ZodNullable<z.ZodUnknown>>;
  issues: z.ZodOptional<z.ZodArray<z.ZodUnknown>>;
  git: z.ZodUnknown;
}> = z.object({
  syncPath: z.string(),
  lastSync: z.string().optional(),
  watching: z.boolean(),
  /** The import a start ran and what it could not import. */
  lastStartupImport: z.unknown().nullable().optional(),
  issues: z.array(z.unknown()).optional(),
  git: z.unknown(),
});

export const statusRead: ReadDefinition<
  "status",
  z.ZodObject<Record<never, never>>,
  typeof statusOutput
> = defineRead({
  name: "status",
  description:
    "Only for directory or git sync questions, including 'what is the status' after a sync. Reports the directory, last sync, startup import issues, git branch, changes and remote; without a remote, localHistory is the history kept on this server. Not for saving or checking entries or chat uploads.",
  permission: "admin",
  input: z.object({}),
  output: statusOutput,
});

const historyInput: z.ZodObject<{
  entityType: z.ZodString;
  id: z.ZodString;
  sha: z.ZodOptional<z.ZodString>;
  limit: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  entityType: z.string().min(1),
  id: z.string().min(1),
  sha: z
    .string()
    .optional()
    .describe("A revision from the history, to read the entry as it was"),
  limit: z.number().int().positive().max(100).optional(),
});

const historyOutput: z.ZodObject<{
  entityType: z.ZodString;
  id: z.ZodString;
  commits: z.ZodOptional<z.ZodArray<z.ZodUnknown>>;
  sha: z.ZodOptional<z.ZodString>;
  content: z.ZodOptional<z.ZodString>;
}> = z.object({
  entityType: z.string(),
  id: z.string(),
  commits: z.array(z.unknown()).optional(),
  sha: z.string().optional(),
  content: z.string().optional(),
});

export const historyRead: ReadDefinition<
  "history",
  typeof historyInput,
  typeof historyOutput
> = defineRead({
  name: "history",
  description:
    "An entry's git version history: its commits, newest first, or with sha its content at that revision.",
  permission: "admin",
  input: historyInput,
  output: historyOutput,
});

export interface SyncOperationsDeps {
  readonly directorySync: IDirectorySync;
  readonly context: DirectorySyncCore;
  readonly pluginId: string;
  readonly gitSync?: IGitSync | undefined;
  /** Why the configured repository is not connected, when it was refused. */
  readonly gitConnectRefusal?: (() => string | undefined) | undefined;
  /** Why a brain without a remote keeps no local history, when it can't. */
  readonly noHistory?: (() => string | undefined) | undefined;
  readonly operationStatus?: DirectorySyncOperationStatusService | undefined;
}

/** Runs a sync as the caller asked it, from Studio or a conversation. */
export async function runSync(
  deps: SyncOperationsDeps,
  caller: OperatorCaller | null,
  input: z.output<typeof syncInput>,
  interfaceType: string,
): Promise<z.output<typeof syncOutput>> {
  if (!caller) {
    throw new SdkError("permission_denied", {
      publicMessage: "Directory sync requires a signed-in admin",
    });
  }
  const channelId = caller.conversation?.channelId;
  const readers = caller.conversation?.readers;
  const via = caller.conversation?.interfaceType ?? interfaceType;
  const toolContext: ToolContext = {
    interfaceType: via,
    actor: caller.ref,
    userPermissionLevel: caller.permission,
    ...(channelId ? { channelId } : {}),
    ...(readers ? { readers } : {}),
  };
  const result = await requestDirectorySync({
    context: deps.context,
    directorySync: deps.directorySync,
    // A conversation names its channel; Studio its admin; else the package.
    source: channelId
      ? `${via}:${channelId}`
      : via === "studio"
        ? `studio:${caller.actor.id}`
        : `plugin:${deps.pluginId}`,
    interfaceType: via,
    channelId,
    toolContext,
    gitSync: deps.gitSync,
    operationStatus: deps.operationStatus,
    full: input.full === true,
  });
  return {
    accepted: result.status === "queued",
    status: result.status,
    ...(result.runId ? { runId: result.runId } : {}),
    ...(result.gitPulled ? { jobId: result.jobId } : {}),
    ...(!result.gitPulled && result.status === "queued"
      ? { batchId: result.batchId }
      : {}),
  };
}

/** Where sync stands: the directory, the startup import's issues, and git. */
export async function readStatus(
  deps: SyncOperationsDeps,
): Promise<z.input<typeof statusOutput>> {
  const syncStatus = await deps.directorySync.getStatus();
  const snapshot = deps.operationStatus
    ? await deps.operationStatus.getSnapshot()
    : undefined;
  const startup = snapshot?.lastStartupRun;
  const git = deps.gitSync ? await deps.gitSync.getStatus() : undefined;
  const leftOut = git ? await leftOutFiles(deps.directorySync, git) : [];
  const refusal = deps.gitConnectRefusal?.();
  const noHistory = deps.noHistory?.();
  return {
    syncPath: syncStatus.syncPath,
    ...(syncStatus.lastSync
      ? { lastSync: syncStatus.lastSync.toISOString() }
      : {}),
    watching: syncStatus.watching,
    ...(snapshot
      ? {
          lastStartupImport: startup
            ? {
                outcome: startup.outcome,
                startedAt: startup.startedAt,
                completedAt: startup.completedAt,
                summary: startup.summary,
                imported: startup.imported,
                failed: startup.failed,
                quarantined: startup.quarantined,
              }
            : null,
          issues: snapshot.issues.map((issue) => ({
            kind: issue.kind,
            ...(issue.path ? { path: issue.path } : {}),
            message: issue.message,
            occurredAt: issue.occurredAt,
          })),
        }
      : {}),
    git: git
      ? !deps.gitSync?.hasRemote() && !git.remote && !git.notSyncing
        ? {
            configured: false,
            localHistory: {
              branch: git.branch,
              hasChanges: git.hasChanges,
              ...(git.lastCommit ? { lastCommit: git.lastCommit } : {}),
              ...(leftOut.length > 0 && { leftOutByGitignore: leftOut }),
              ...(git.settingsNotUsed && {
                settingsNotUsed: git.settingsNotUsed,
              }),
            },
          }
        : {
            isRepo: git.isRepo,
            branch: git.branch,
            hasChanges: git.hasChanges,
            ahead: git.ahead,
            behind: git.behind,
            remote: git.remote,
            connected: git.connected,
            ...(git.notSyncing ? { notSyncing: git.notSyncing } : {}),
            ...(git.moving ? { moving: git.moving } : {}),
            ...(leftOut.length > 0 && { leftOutByGitignore: leftOut }),
            ...(git.settingsNotUsed && {
              settingsNotUsed: git.settingsNotUsed,
            }),
            // Not reached, or reached and refused by a sync since.
            ...(git.isRepo && !git.connected && !git.notSyncing
              ? {
                  notConnected: notConnectedReason(
                    snapshot?.issues.some(
                      ({ kind }) => kind === "connection",
                    ) ?? false,
                  ),
                }
              : {}),
          }
      : refusal
        ? { configured: true, connected: false, refused: refusal }
        : { configured: false, ...(noHistory ? { noHistory } : {}) },
  };
}

/** The brains an earlier version says it was written from, as its file kept them. */
function brainsOfVersion(entityType: string, content: string): string[] {
  try {
    const { frontmatter } = parseMarkdown(content);
    return brainsBehind({
      entityType,
      metadata: frontmatter,
      fromBrains: readFromBrains(frontmatter["fromBrains"]),
    });
  } catch {
    // A header that cannot be read may name any.
    return content.includes("fromBrains") ? [UNNAMED_BRAIN] : [];
  }
}

/** An entry's commits, or its content at one of them. */
export async function readHistory(
  deps: SyncOperationsDeps,
  input: z.output<typeof historyInput>,
): Promise<z.input<typeof historyOutput>> {
  if (!deps.gitSync) {
    throw new SdkError("not_found", {
      publicMessage: "This brain keeps no git history of its content",
    });
  }
  const { entityService } = deps.context;
  // Where the entry's file is, which for a note is no folder of its type.
  const filePath = buildEntityPath(
    input.id,
    input.entityType,
    entityService.fileExtension(input.entityType),
    containmentOf(entityService),
  );
  const { entityType, id } = input;
  if (input.sha) {
    const content = await deps.gitSync.show(input.sha, filePath);
    notePeerContent(brainsOfVersion(entityType, content));
    return { entityType, id, sha: input.sha, content };
  }
  const commits = await deps.gitSync.log(filePath, input.limit ?? 10);
  return { entityType, id, commits };
}
