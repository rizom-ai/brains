import {
  MIN_BRAIN_VERSION,
  type DeleteDecision,
  type FileNote,
  type FirstSyncPlan,
  type Notice,
  type SyncEngine,
  type SyncReport,
} from "@brains/vault-sync";
import type { CommandResult } from "../lib/command-result";
import type { VaultIo } from "./vault-io";

/** Exit status when the person has something to do before it can sync. */
export const NEEDS_ACTION = 2;

export const needs = (message: string): CommandResult => ({
  success: false,
  message,
  exitCode: NEEDS_ACTION,
});

/** How many paths of one kind are listed before the rest are counted. */
const LISTED = 20;

export function listed(
  io: VaultIo,
  title: string,
  paths: readonly string[],
): void {
  if (paths.length === 0) return;
  io.out(`${title} (${paths.length}):`);
  for (const path of paths.slice(0, LISTED)) io.out(`  ${path}`);
  if (paths.length > LISTED) io.out(`  …and ${paths.length - LISTED} more`);
}

const withReasons = (notes: readonly FileNote[]): string[] =>
  notes.map((note) => `${note.path}: ${note.reason}`);

export function showPlan(io: VaultIo, plan: FirstSyncPlan): void {
  if (io.events) {
    io.events.plan(plan);
    return;
  }
  io.out("The first sync of this folder will:");
  listed(io, "Download", plan.download);
  listed(io, "Send up", plan.upload);
  listed(
    io,
    "Replace with the brain's version, keeping this folder's in Conflicts/",
    plan.replace,
  );
  listed(io, "Keep in this folder only", withReasons(plan.localOnly));
  if (plan.agreed.length > 0) {
    io.out(`${plan.agreed.length} files are the same in both already.`);
  }
}

function describeNotice(notice: Notice): string {
  switch (notice.kind) {
    case "conflict":
      return `${notice.path} changed in both places: the brain's version is in the file, this folder's is in ${notice.copy}${notice.inInbox ? ", and the brain's Inbox has the conflict" : ""}.`;
    case "conflict-changed":
      return `${notice.path} changed after its conflict was shown: nothing was replaced.`;
    case "rename-undone":
      return `${notice.from} was moved back from ${notice.to}: ${notice.reason}`;
  }
}

export function showReport(io: VaultIo, report: SyncReport): void {
  if (io.events) {
    io.events.report(report);
    return;
  }
  listed(io, "Downloaded", report.downloaded);
  listed(io, "Sent up", report.uploaded);
  listed(io, "Deleted in the brain", report.deletedInBrain);
  listed(io, "Moved to .rizom-brain/trash", report.trashed);
  for (const notice of report.notices) io.out(describeNotice(notice));
  listed(io, "Refused by the brain", withReasons(report.issues));
  if (report.localOnly.length > 0) {
    io.out(`${report.localOnly.length} files stay in this folder only.`);
  }
}

/** What a sync that could not be made tells the person. */
export function stopped(
  report: SyncReport,
  brain: string,
): CommandResult | undefined {
  switch (report.status) {
    case "offline":
      return {
        success: false,
        message: `${brain} cannot be reached. No files were changed.`,
        exitCode: 1,
      };
    case "unavailable":
      return {
        success: false,
        message: `${brain} is not answering for now. No files were changed; try again in a minute.`,
        exitCode: 1,
      };
    case "signed-out":
      return needs(
        `${brain} refused the app password. Run brain vault with --connect to confirm a new one in the browser (:Brain connect in Neovim), or create one in Studio's Drive section and set BRAIN_VAULT_USERNAME and BRAIN_VAULT_PASSWORD.`,
      );
    case "no-drive":
      return needs(`${brain} has no drive. No files were changed.`);
    case "old-brain":
      return needs(
        `${brain} is older than brain vault needs: it needs version ${MIN_BRAIN_VERSION} or later. No files were changed.`,
      );
    default:
      return undefined;
  }
}

/** The answer to a deletion decision: make every deletion it holds. */
export function deleteAll(
  decision: DeleteDecision,
): Parameters<SyncEngine["resolveDeletes"]>[0] {
  return {
    ...(decision.localMissing.length > 0
      ? {
          localMissing: {
            paths: decision.localMissing,
            action: "delete" as const,
          },
        }
      : {}),
    ...(decision.remoteGone.length > 0
      ? {
          remoteGone: { paths: decision.remoteGone, action: "trash" as const },
        }
      : {}),
  };
}

export const DELETIONS_WAIT =
  "These deletions wait for a yes: run brain vault on a terminal to decide. Nothing was deleted.";

// A second run is refused while the first still holds the folder lock.
export const DELETIONS_DECLINED =
  "Nothing was deleted. You'll be asked again when you restart brain vault. In Neovim, run :Brain stop, then :Brain start. On a terminal, stop the current sync before starting another.";

export const DELETE_QUESTION = "Delete these in the other place as well?";

export function showDecision(io: VaultIo, decision: DeleteDecision): void {
  listed(
    io,
    "Gone from this folder, still in the brain",
    decision.localMissing,
  );
  listed(io, "Gone from the brain, still in this folder", decision.remoteGone);
}
