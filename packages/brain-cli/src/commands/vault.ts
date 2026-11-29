import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import {
  DriveClient,
  MIN_BRAIN_VERSION,
  SyncEngine,
  driveUrl,
  type FileNote,
  type FirstSyncPlan,
  type HttpFetch,
  type Notice,
  type SyncReport,
} from "@brains/vault-sync";
import {
  FolderVault,
  folderStateStore,
  folderStateUnreadable,
} from "@brains/vault-sync/folder";
import type { CommandResult } from "../lib/command-result";
import {
  loadLogin,
  saveLogin,
  type VaultLogin,
} from "../lib/vault-credentials";

/** How `brain vault` talks to the person: a terminal, or nothing to ask. */
export interface VaultIo {
  /** Whether there is a person at a terminal to ask. */
  interactive: boolean;
  out(line: string): void;
  /** A yes or no; false when nobody is there to answer. */
  confirm(question: string): Promise<boolean>;
  /** An app password typed by the person, or nothing. */
  askLogin(origin: string): Promise<VaultLogin | undefined>;
}

export interface VaultDeps {
  fetch: HttpFetch;
  io: VaultIo;
  env: Record<string, string | undefined>;
  credentialsFile: string;
}

export interface VaultOptions {
  /** The brain, when the folder does not name one yet. */
  address?: string;
  /** Sync once and exit. */
  once: boolean;
  /** Say yes to the first sync's plan. */
  yes?: boolean;
}

/** Exit status when the person has something to do before it can sync. */
const NEEDS_ACTION = 2;

const needs = (message: string): CommandResult => ({
  success: false,
  message,
  exitCode: NEEDS_ACTION,
});

/** How many paths of one kind are listed before the rest are counted. */
const LISTED = 20;

function listed(io: VaultIo, title: string, paths: readonly string[]): void {
  if (paths.length === 0) return;
  io.out(`${title} (${paths.length}):`);
  for (const path of paths.slice(0, LISTED)) io.out(`  ${path}`);
  if (paths.length > LISTED) io.out(`  …and ${paths.length - LISTED} more`);
}

const withReasons = (notes: readonly FileNote[]): string[] =>
  notes.map((note) => `${note.path}: ${note.reason}`);

function showPlan(io: VaultIo, plan: FirstSyncPlan): void {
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

function showReport(io: VaultIo, report: SyncReport): void {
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
function stopped(report: SyncReport, brain: string): CommandResult | undefined {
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
        `${brain} refused the app password. Create a new one in Studio's Drive section and set BRAIN_VAULT_USERNAME and BRAIN_VAULT_PASSWORD, or run brain vault on a terminal to enter it.`,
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

/** The app password: the environment's, the one kept, or one the person types. */
async function login(
  key: string,
  brain: string,
  deps: VaultDeps,
): Promise<VaultLogin | undefined> {
  const username = deps.env["BRAIN_VAULT_USERNAME"];
  const password = deps.env["BRAIN_VAULT_PASSWORD"];
  if (username && password) return { username, password };
  const kept = await loadLogin(deps.credentialsFile, key);
  if (kept) return kept;
  if (!deps.io.interactive) return undefined;
  return deps.io.askLogin(brain);
}

/** A brain's address as the drive's, the one form two spellings share. */
const keyOf = (address: string): string => driveUrl(address).href;

/** A brain's address as the person reads it: no `/dav/`, no trailing slash. */
const shownOf = (key: string): string => key.replace(/\/dav\/$/, "");

/** An error the file system raised, as opposed to one in this code. */
function fileSystemError(error: unknown): error is Error & { code: string } {
  return (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string" &&
    "syscall" in error
  );
}

/** Whether a path is there and is not a folder. */
async function notAFolder(path: string): Promise<boolean> {
  try {
    return !(await stat(path)).isDirectory();
  } catch (error) {
    if (fileSystemError(error) && error.code === "ENOENT") return false;
    throw error;
  }
}

/**
 * Keep a folder in step with a brain: `brain vault <folder>`. The folder's
 * brain is named once and kept in its state once a sync with it worked; the
 * first sync shows its plan and starts on a yes.
 */
export async function runVault(
  folderArg: string,
  options: VaultOptions,
  deps: VaultDeps,
): Promise<CommandResult> {
  if (!options.once) {
    return needs(
      "brain vault keeps syncing in a later version. For now, run it with --once to sync once.",
    );
  }
  const folder = resolve(folderArg);
  if (await notAFolder(folder)) {
    return needs(`${folder} is a file, not a folder.`);
  }
  if (await folderStateUnreadable(folder)) {
    return needs(
      `The sync record in ${folder}/.rizom-brain/state.json cannot be read, so which brain this folder syncs with is not known. Move .rizom-brain aside and sync again: the first sync shows what it will do before it does it.`,
    );
  }
  const store = folderStateStore(folder);
  const state = await store.load();
  const named = options.address ?? (state.address || undefined);
  if (named === undefined) {
    return needs(
      `Name the brain this folder syncs with: brain vault ${folderArg} --address <brain>`,
    );
  }
  const key = keyOf(named);
  const brain = shownOf(key);
  if (state.address !== "" && keyOf(state.address) !== key) {
    return needs(
      `This folder syncs with ${shownOf(keyOf(state.address))}, not ${brain}. Use another folder for another brain.`,
    );
  }

  const credentials = await login(key, brain, deps);
  if (credentials === undefined) {
    return needs(
      `No app password for ${brain}. Create one in Studio's Drive section, then set BRAIN_VAULT_USERNAME and BRAIN_VAULT_PASSWORD, or run brain vault on a terminal to enter it.`,
    );
  }

  const engine = new SyncEngine({
    vault: new FolderVault(folder),
    drive: new DriveClient({ address: named, ...credentials }, deps.fetch),
    store,
  });

  try {
    return await sync(
      engine,
      { folder, key, brain, credentials },
      options,
      deps,
    );
  } catch (error) {
    if (!fileSystemError(error)) throw error;
    return {
      success: false,
      message: `Something in ${folder} could not be written or read (${error.code}): ${error.message}`,
      exitCode: 1,
    };
  }
}

async function sync(
  engine: SyncEngine,
  brainOf: {
    folder: string;
    key: string;
    brain: string;
    credentials: VaultLogin;
  },
  options: VaultOptions,
  deps: VaultDeps,
): Promise<CommandResult> {
  const { io } = deps;
  const { folder, key, brain, credentials } = brainOf;
  const store = folderStateStore(folder);

  let report = await engine.sync();
  const failed = stopped(report, brain);
  if (failed) return failed;

  // The app password worked: kept for next time, unless the environment holds it.
  if (!deps.env["BRAIN_VAULT_PASSWORD"]) {
    await saveLogin(deps.credentialsFile, key, credentials);
  }

  if (report.status === "first-sync" && report.firstSync) {
    showPlan(io, report.firstSync);
    const yes =
      options.yes === true ||
      (io.interactive && (await io.confirm("Make the first sync?")));
    if (!yes) {
      if (io.interactive) {
        io.out("No files were changed.");
        return { success: true };
      }
      return needs(
        "The first sync waits for a yes: run brain vault again with --yes, or on a terminal.",
      );
    }
    report = await engine.applyFirstSync();
    const failedApply = stopped(report, brain);
    if (failedApply) return failedApply;
  }

  // In step with this brain: the folder is its from now on.
  const kept = await store.load();
  if (kept.address !== key) await store.save({ ...kept, address: key });

  showReport(io, report);

  const decision = report.decision;
  if (decision) {
    listed(
      io,
      "Gone from this folder, still in the brain",
      decision.localMissing,
    );
    listed(
      io,
      "Gone from the brain, still in this folder",
      decision.remoteGone,
    );
    const yes =
      io.interactive &&
      (await io.confirm("Delete these in the other place as well?"));
    if (!yes) {
      return needs(
        "These deletions wait for a yes: run brain vault on a terminal to decide. Nothing was deleted.",
      );
    }
    const resolved = await engine.resolveDeletes({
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
            remoteGone: {
              paths: decision.remoteGone,
              action: "trash" as const,
            },
          }
        : {}),
    });
    const failedResolve = stopped(resolved, brain);
    if (failedResolve) return failedResolve;
    showReport(io, resolved);
  }

  io.out(`In step with ${brain}.`);
  return { success: true };
}
