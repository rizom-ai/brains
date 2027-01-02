import { recordConflictContract } from "@brains/contracts";
import type { DirectorySyncOperationStatusService } from "./directory-sync-operation-status";
import { runtimeStateSyncBase, type SyncConflicts } from "./sync-base";
import type { DirectorySyncContext } from "./sync-context";

/** Where a running brain keeps the edits that lost to a newer version. */
export function brainSyncConflicts(
  context: Pick<DirectorySyncContext, "runtime" | "runtimeState">,
  status: () =>
    Pick<DirectorySyncOperationStatusService, "recordIssue"> | undefined,
): SyncConflicts {
  return {
    base: runtimeStateSyncBase(context.runtimeState),
    // Unanswered when the conflict service is not running here; the
    // file then stays as it is until one answers.
    record: async (request): Promise<boolean> =>
      (await context.runtime.messaging.request(recordConflictContract, request))
        .status === "answered",
    report: async (path, message): Promise<void> => {
      await status()?.recordIssue({ kind: "import", path, message });
    },
  };
}
