import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import {
  DriveClient,
  SyncEngine,
  driveUrl,
  type DeleteDecision,
  type AskAnswer,
  type CommentAnswer,
  type CommentsAnswer,
  DriveAuthError,
  DriveOfflineError,
  filledTemplate,
  type PublishAnswer,
  type VaultShape,
  type RelatedAnswer,
  type SearchAnswer,
  type BrainsAnswer,
  type ResolveAnswer,
  type SyncReport,
} from "@brains/vault-sync";
import {
  FolderVault,
  folderStateStore,
  folderStateUnreadable,
  lockFolder,
} from "@brains/vault-sync/folder";
import { getErrorMessage } from "@brains/utils/error";
import { generateIdFromText } from "@brains/utils/string-utils";
import type { CommandResult } from "../lib/command-result";
import {
  commentActionOf,
  placedProposals,
  placedThreads,
} from "../lib/vault-comments";
import { saveLogin, type VaultLogin } from "../lib/vault-credentials";
import { follow, type Relay } from "./vault-follow";
import type { ShapesFailure, VaultDeps, VaultOptions } from "./vault-io";
import { login } from "./vault-login";
import {
  NEEDS_ACTION,
  deleteAll,
  DELETE_QUESTION,
  DELETIONS_DECLINED,
  DELETIONS_WAIT,
  needs,
  showDecision,
  showPlan,
  showReport,
  stopped,
} from "./vault-messages";

/** A brain's address as the drive's, the one form two spellings share. */
const keyOf = (address: string): string => driveUrl(address).href;

/** A day as the person sees it, in their own time zone: YYYY-MM-DD. */
function localDate(now: Date): string {
  const two = (value: number): string => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** The brain's types as the drive describes them, or why they could not be read. */
async function readShapes(
  drive: DriveClient,
): Promise<VaultShape[] | ShapesFailure> {
  try {
    const shapes = await drive.vaultShapes();
    return shapes ?? { status: "old-brain" };
  } catch (error) {
    if (error instanceof DriveOfflineError) return { status: "offline" };
    if (error instanceof DriveAuthError) return { status: "signed-out" };
    return { status: "unavailable" };
  }
}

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

/** What went wrong in a run, as the person is told it. */
function failureOf(error: unknown, folder: string): CommandResult {
  if (fileSystemError(error)) {
    return {
      success: false,
      message: `Something in ${folder} could not be written or read (${error.code}): ${error.message}`,
      exitCode: 1,
    };
  }
  return {
    success: false,
    message: `brain vault stopped: ${getErrorMessage(error)}`,
    exitCode: 1,
  };
}

/** Exit status for a run stopped with Ctrl+C before it was done, as shells have it. */
const INTERRUPTED = 130;

/**
 * Keep a folder in step with a brain: `brain vault <folder>`. The folder's
 * brain is named once and kept in its state once a sync with it worked; the
 * first sync shows its plan and starts on a yes. Without `--once` it then
 * follows the brain and the folder until it is stopped.
 */
export async function runVault(
  folderArg: string,
  options: VaultOptions,
  deps: VaultDeps,
): Promise<CommandResult> {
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

  if (
    options.connect &&
    deps.env["BRAIN_VAULT_USERNAME"] &&
    deps.env["BRAIN_VAULT_PASSWORD"]
  ) {
    return needs(
      "BRAIN_VAULT_USERNAME and BRAIN_VAULT_PASSWORD are set, and an app password from them comes first: unset them to connect in the browser.",
    );
  }
  const credentials = await login(key, brain, options, deps).catch(
    (error: unknown) => failureOf(error, folder),
  );
  if (credentials && "success" in credentials) return credentials;
  if (credentials === undefined) {
    if (options.connect && !deps.signal?.aborted) {
      return needs(
        `Nothing was confirmed in the browser for ${brain}. A brain from before Connect for brain vault shows no Connect card: create an app password in its Drive section, then set BRAIN_VAULT_USERNAME and BRAIN_VAULT_PASSWORD, or run brain vault on a terminal to enter it.`,
      );
    }
    return needs(
      `No app password for ${brain}. Run brain vault with --connect to confirm one in your brain, in the browser (:Brain connect in Neovim); or create one in Studio's Drive section, then set BRAIN_VAULT_USERNAME and BRAIN_VAULT_PASSWORD, or run brain vault on a terminal to enter it.`,
    );
  }

  const lock = await lockFolder(folder).catch((error: unknown) =>
    failureOf(error, folder),
  );
  if ("heldBy" in lock) {
    return needs(
      `brain vault is already syncing ${folder} (process ${lock.heldBy}). Stop that one first.`,
    );
  }
  if (!("release" in lock)) return lock;

  const vault = new FolderVault(folder);
  const drive = new DriveClient({ address: named, ...credentials }, deps.fetch);
  const engine = new SyncEngine({ vault, drive, store });
  const brainOf = { folder, key, brain, credentials };
  // The editor is heard from the start: a file it holds unsaved is left
  // alone by the first sync too.
  const relay: Relay = {
    savedEarly: new Set(),
    syncEarly: false,
    settleEarly: [],
  };
  const unlisten = deps.io.listen?.({
    unsaved: (paths): void => vault.setUnsaved(paths),
    saved: (path): void => {
      // Saved, so not being typed in, and not unsaved any more.
      vault.settled(path);
      if (relay.saved) relay.saved(path);
      else relay.savedEarly.add(path);
    },
    sync: (): void => {
      if (relay.sync) relay.sync();
      else relay.syncEarly = true;
    },
    // Conflicts are told and settled while following; following tells them as it starts.
    conflicts: (id): void => relay.conflicts?.(id),
    settle: (copy, keep, seen): void => {
      if (relay.settle) relay.settle(copy, keep, seen);
      else relay.settleEarly.push({ copy, keep, ...(seen ? { seen } : {}) });
    },
    // Asked of the brain at once: it reads nothing a sync writes.
    related: (path, id, limit, brains): void => {
      void engine
        .related(path, limit, { brains })
        .catch((): RelatedAnswer => ({ status: "unavailable" }))
        .then((answer) => deps.io.events?.related(answer, id));
    },
    search: (query, id, limit, brains): void => {
      void engine
        .search(query, limit ?? 10, { brains })
        .catch((): SearchAnswer => ({ status: "unavailable" }))
        .then((answer) => deps.io.events?.found(answer, id));
    },
    brains: (id): void => {
      void engine
        .brains()
        .catch((): BrainsAnswer => ({ status: "unavailable" }))
        .then((answer) => deps.io.events?.brains(answer, id));
    },
    resolve: (address, id, readable): void => {
      void engine
        .resolve(address, { readable })
        .catch((): ResolveAnswer => ({ status: "unavailable" }))
        .then((answer) => deps.io.events?.resolved(answer, id));
    },
    // Asked and answered at once too: a question is not a sync's to wait on.
    question: (input, id): void => {
      void engine
        .ask(input)
        .catch((): AskAnswer => ({ status: "unavailable" }))
        .then((answer) => deps.io.events?.reply(answer, id));
    },
    approval: (input, id): void => {
      void engine
        .answerAsk(input)
        .catch((): AskAnswer => ({ status: "unavailable" }))
        .then((answer) => deps.io.events?.reply(answer, id));
    },
    publish: (path, id): void => {
      // What the editor shows is not what the file holds: nothing is sent.
      if (vault.holdsUnsaved(path)) {
        deps.io.events?.published(
          {
            status: "unsent",
            reason: "Save it first: what is published is what the file holds.",
          },
          id,
        );
        return;
      }
      void engine
        .publish(path)
        .catch((): PublishAnswer => ({ status: "unavailable" }))
        .then((answer) => {
          deps.io.events?.published(answer, id);
          // A publish that lost to the brain's version made a conflict: told.
          relay.conflicts?.();
          // The brain marked it published: that comes into the file.
          if (answer.status !== "published") return;
          if (relay.sync) relay.sync();
          else relay.syncEarly = true;
        });
    },
    // The brain's types, read as they are asked for: they change rarely.
    shapes: (id): void => {
      void readShapes(drive).then((shapes) =>
        deps.io.events?.shapes(
          Array.isArray(shapes)
            ? {
                status: "ok",
                types: shapes
                  .filter((shape) => !shape.singleton)
                  .map((shape) => shape.entityType),
              }
            : shapes,
          id,
        ),
      );
    },
    template: (input, id): void => {
      void readShapes(drive).then((shapes) => {
        if (!Array.isArray(shapes)) {
          deps.io.events?.template(shapes, id);
          return;
        }
        const filled = filledTemplate(shapes, input.entityType, {
          title: input.title,
          date: input.date ?? localDate(new Date()),
        });
        deps.io.events?.template(
          filled.status === "ok"
            ? // The id the brain itself makes of a title, in any script.
              { ...filled, entryId: generateIdFromText(input.title) }
            : filled,
          id,
        );
      });
    },
    // Read and written at once, saved or not: a passage is kept by its
    // words, so the file need not go up first.
    comments: ({ path, buffer }, id): void => {
      void engine
        .comments(path)
        .catch((): CommentsAnswer => ({ status: "unavailable" }))
        .then((answer) =>
          deps.io.events?.comments(
            answer.status === "ok"
              ? {
                  status: "ok",
                  threads: placedThreads(buffer, answer.threads),
                  proposals: placedProposals(buffer, answer.proposals),
                }
              : answer,
            id,
          ),
        );
    },
    comment: ({ path, action: asked }, id): void => {
      const action = commentActionOf(asked);
      if ("status" in action) {
        deps.io.events?.commented(action, id);
        return;
      }
      void engine
        .comment(path, action)
        .catch((): CommentAnswer => ({ status: "unavailable" }))
        .then((answer) => deps.io.events?.commented(answer, id));
    },
  });
  try {
    deps.io.events?.state("syncing");
    const first = await sync(engine, brainOf, options, deps);
    // Stopped before the folder was in step: it says so. Stopped after,
    // the run ends as a stop of following does.
    if (deps.signal?.aborted && !first.synced) {
      return {
        success: false,
        message:
          "Stopped before the sync was done. What was synced stays; the next run goes on from there.",
        exitCode: INTERRUPTED,
      };
    }
    if (deps.signal?.aborted && !options.once) {
      deps.io.out("Stopped.");
      return { success: true };
    }
    if (options.once || !first.synced) return first.result;
    if (!first.result.success && first.result.message) {
      deps.io.out(first.result.message);
    }
    return await follow(
      {
        engine,
        drive,
        vault,
        ...brainOf,
        relay,
        ...(first.decided ? { decided: first.decided } : {}),
      },
      deps,
    );
  } catch (error) {
    return failureOf(error, folder);
  } finally {
    unlisten?.();
    await lock.release();
  }
}

/**
 * Deletions the sync did not make on its own: asked on a terminal, waiting
 * otherwise. Nothing when there is nothing to decide or it was decided.
 */
async function decide(
  engine: SyncEngine,
  report: SyncReport,
  brain: string,
  deps: VaultDeps,
): Promise<CommandResult | undefined> {
  const { io } = deps;
  const decision = report.decision;
  if (!decision) return undefined;
  showDecision(io, decision);
  const yes =
    io.interactive && (await io.confirm(DELETE_QUESTION, deps.signal));
  if (!yes) {
    return needs(io.interactive ? DELETIONS_DECLINED : DELETIONS_WAIT);
  }
  const resolved = await engine.resolveDeletes(deleteAll(decision));
  const failedResolve = stopped(resolved, brain);
  if (failedResolve) return failedResolve;
  showReport(io, resolved);
  return undefined;
}

/**
 * The first sync of a run. `synced` when the folder is in step with the
 * brain from here on, or only deletions wait: following can start.
 */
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
): Promise<{
  result: CommandResult;
  synced: boolean;
  /** Deletions asked about or told of already. */
  decided?: DeleteDecision;
}> {
  const { io } = deps;
  const { folder, key, brain, credentials } = brainOf;
  const store = folderStateStore(folder);
  const notSynced = (
    result: CommandResult,
  ): { result: CommandResult; synced: boolean } => ({ result, synced: false });

  let report = await engine.sync();
  const failed = stopped(report, brain);
  if (failed) return notSynced(failed);

  // The app password worked: kept for next time, unless the environment holds it.
  if (!deps.env["BRAIN_VAULT_PASSWORD"]) {
    await saveLogin(deps.credentialsFile, key, credentials);
  }

  if (report.status === "first-sync" && report.firstSync) {
    showPlan(io, report.firstSync);
    const yes =
      options.yes === true ||
      (io.interactive &&
        (await io.confirm("Make the first sync?", deps.signal)));
    if (!yes) {
      if (io.interactive) {
        io.out("No files were changed.");
        return notSynced({ success: true });
      }
      return notSynced(
        needs(
          "The first sync waits for a yes: run brain vault again with --yes, or on a terminal.",
        ),
      );
    }
    report = await engine.applyFirstSync();
    const failedApply = stopped(report, brain);
    if (failedApply) return notSynced(failedApply);
  }

  // In step with this brain: the folder is its from now on.
  const kept = await store.load();
  if (kept.address !== key) await store.save({ ...kept, address: key });

  showReport(io, report);
  const waiting = await decide(engine, report, brain, deps);
  if (waiting) {
    // Deletions waiting still leave the folder in step for everything else.
    return {
      result: waiting,
      synced: waiting.exitCode === NEEDS_ACTION,
      ...(report.decision ? { decided: report.decision } : {}),
    };
  }
  io.out(`In step with ${brain}.`);
  return { result: { success: true }, synced: true };
}
