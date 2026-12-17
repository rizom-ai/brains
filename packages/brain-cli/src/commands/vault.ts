import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import {
  ChangeFollower,
  ChangeWatcher,
  DriveClient,
  MIN_BRAIN_VERSION,
  SyncEngine,
  driveUrl,
  fullSyncDue,
  type DeleteDecision,
  type Watching,
  type FileNote,
  type FirstSyncPlan,
  type HttpFetch,
  type Notice,
  type AskAnswer,
  DriveAuthError,
  DriveOfflineError,
  filledTemplate,
  type FilledTemplate,
  type PublishAnswer,
  type VaultShape,
  type RelatedAnswer,
  type SearchAnswer,
  type BrainsAnswer,
  type ResolveAnswer,
  type SyncReport,
} from "@brains/vault-sync";
import {
  BUSY_MS,
  FolderVault,
  folderStateStore,
  folderStateUnreadable,
  lockFolder,
  watchFolder,
} from "@brains/vault-sync/folder";
import { getErrorMessage } from "@brains/utils/error";
import { generateIdFromText } from "@brains/utils/string-utils";
import type { CommandResult } from "../lib/command-result";
import { connectInBrowser } from "../lib/vault-connect";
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
  /** A yes or no; false when nobody is there to answer, or `signal` stops the asking. `initial` is the answer offered first. */
  confirm(
    question: string,
    signal?: AbortSignal,
    initial?: boolean,
  ): Promise<boolean>;
  /** An app password typed by the person, or nothing. */
  askLogin(origin: string): Promise<VaultLogin | undefined>;
  /** For an editor: what a sync makes and plans, as data rather than text. */
  events?: VaultEvents;
  /** For an editor: hear its commands while following; returns how to stop hearing them. */
  listen?(commands: VaultCommands): () => void;
}

/** Where a run of `brain vault` is, as an editor shows it. */
export type VaultState =
  | "syncing"
  | "in-step"
  | "away"
  /** A sync failed, other than for the brain being away: tried again soon. */
  | "retrying"
  | "stopped";

/** What an editor is told besides text. */
export interface VaultEvents {
  plan(plan: FirstSyncPlan): void;
  report(report: SyncReport): void;
  state(state: VaultState): void;
  /** The conflicts waiting for a choice: the brain's version in the file, the person's in the copy. */
  conflicts(conflicts: VaultConflict[], id?: number): void;
  /** A conflict settled, or not: `done` false when its file changed after it was shown. */
  settled(settled: {
    /** Absent when the conflict was no longer waiting. */
    path?: string;
    copy: string;
    keep: "brain" | "mine";
    done: boolean;
    /** Why it was not done: the file changed since it was shown, the editor holds it unsaved, or the conflict is gone. */
    reason?: "changed" | "unsaved" | "gone";
  }): void;
  /** What the brain relates to a file, answering the editor's ask by its id. */
  related(answer: RelatedAnswer, id: number): void;
  /** What a search of the brain found, by the editor's id. */
  found(answer: SearchAnswer, id: number): void;
  /** The brains a note may link to, by the editor's id. */
  brains(answer: BrainsAnswer, id: number): void;
  /** Where another brain's entry a link names is, by the editor's id. */
  resolved(answer: ResolveAnswer, id: number): void;
  /** The brain's reply to a question or an approval, by the editor's id. */
  reply(answer: AskAnswer, id: number): void;
  /** What came of publishing a file's entry, by the editor's id. */
  published(answer: PublishAnswer, id: number): void;
  /** The types an entry can be made of, by the editor's id. */
  shapes(answer: ShapesAnswer, id: number): void;
  /** A new entry's text from its type's template, and the id the brain makes of its title, by the editor's id. */
  template(answer: TemplateAnswer, id: number): void;
}

/** Why the brain's types could not be read. */
export interface ShapesFailure {
  status: "old-brain" | "offline" | "unavailable" | "signed-out";
}

/** The types a new entry can be made of: every one the brain keeps more than one of. */
export type ShapesAnswer = { status: "ok"; types: string[] } | ShapesFailure;

/** A type's template filled in, with the id the brain makes of the title, or why not. */
export type TemplateAnswer =
  | (Extract<FilledTemplate, { status: "ok" }> & { entryId: string })
  | Exclude<FilledTemplate, { status: "ok" }>
  | ShapesFailure;

/** A conflict as an editor shows it. */
export interface VaultConflict {
  path: string;
  copy: string;
  flavor: "text" | "file";
  /** What the file held when this was told, by its hash: handed back to settle, so a file changed since is not replaced. */
  seen?: string;
}

/** What an editor asks of a run that follows the brain. */
export interface VaultCommands {
  /** The files it holds unsaved changes for, replacing what it said before. */
  unsaved(paths: string[]): void;
  /** A file it just saved: sent now, not after the pause for typing. */
  saved(path: string): void;
  /** Compare everything now. */
  sync(): void;
  /** Tell the conflicts waiting for a choice; `id` comes back with the answer. */
  conflicts(id?: number): void;
  /** Keep one version of a conflict, by its copy, as it was shown (`seen`). */
  settle(copy: string, keep: "brain" | "mine", seen?: string): void;
  /**
   * Ask what the brain relates to a file, and with `brains` what the brains
   * it is connected with hold near it; answered by `id`, without waiting on
   * a sync.
   */
  related(path: string, id: number, limit?: number, brains?: string): void;
  /**
   * Search the brain, by meaning where it can, and with `brains` the brains
   * it is connected with too; answered by `id`, without waiting on a sync.
   */
  search(query: string, id: number, limit?: number, brains?: string): void;
  /** Tell the brains a note may link to; answered by `id`, without waiting on a sync. */
  brains(id: number): void;
  /**
   * Follow a link to another brain's entry (`@brain/type/id`) to its
   * title and page; with `readable`, from an editor that can show it, to a
   * copy the brain holds or a shared entry's text too. Answered by `id`,
   * without waiting on a sync.
   */
  resolve(address: string, id: number, readable: boolean): void;
  /** Ask the brain a question; replied by `id`, without waiting on a sync. */
  question(
    input: { question: string; conversation?: string; path?: string },
    id: number,
  ): void;
  /** Say yes or no to a change the brain waits to make; replied by `id`. */
  approval(
    input: { conversation: string; approval: string; confirmed: boolean },
    id: number,
  ): void;
  /** Publish the entry a file is, now; what changed goes up first. Answered by `id`. */
  publish(path: string, id: number): void;
  /** Tell the types an entry can be made of; answered by `id`. */
  shapes(id: number): void;
  /** Fill a type's template with a title and a date (today unless given); answered by `id`. */
  template(
    input: { entityType: string; title: string; date?: string },
    id: number,
  ): void;
}

export interface VaultDeps {
  fetch: HttpFetch;
  io: VaultIo;
  env: Record<string, string | undefined>;
  credentialsFile: string;
  /** Open an address in the browser, to connect; none, and brain vault never opens one. */
  openUrl?: (url: string) => Promise<void>;
  /** Stops following the brain; absent with --once. */
  signal?: AbortSignal;
}

export interface VaultOptions {
  /** The brain, when the folder does not name one yet. */
  address?: string;
  /** Sync once and exit. */
  once: boolean;
  /** Say yes to the first sync's plan. */
  yes?: boolean;
  /** Get a new app password by confirming in the brain, in the browser. */
  connect?: boolean;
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

function showReport(io: VaultIo, report: SyncReport): void {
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

/** The app password: the environment's, the one kept, or one the person types. */
/**
 * The app password: the environment's, the one kept, one the brain hands
 * over when the person confirms in the browser, or one the person types.
 * With `connect`, a new one is fetched even when one is kept.
 */
async function login(
  key: string,
  brain: string,
  options: VaultOptions,
  deps: VaultDeps,
): Promise<VaultLogin | undefined> {
  const username = deps.env["BRAIN_VAULT_USERNAME"];
  const password = deps.env["BRAIN_VAULT_PASSWORD"];
  if (username && password) return { username, password };
  if (!options.connect) {
    const kept = await loadLogin(deps.credentialsFile, key);
    if (kept) return kept;
  }
  // A terminal, not an editor: an editor connects when the person asks it to.
  const terminal = deps.io.interactive && !deps.io.events;
  const { openUrl } = deps;
  const inBrowser =
    openUrl !== undefined &&
    (options.connect === true ||
      (terminal &&
        (await deps.io.confirm(
          "Connect in the browser? No: type an app password instead.",
          deps.signal,
          true,
        ))));
  if (inBrowser) {
    const connected = await connectInBrowser(brain, {
      openUrl,
      out: (line): void => deps.io.out(line),
      // Taken only when the brain takes it.
      verify: async (offered): Promise<boolean> => {
        try {
          await new DriveClient(
            { address: brain, ...offered },
            deps.fetch,
          ).list("");
          return true;
        } catch {
          // Refused, away or not a drive: not an app password to keep.
          return false;
        }
      },
      ...(deps.signal ? { signal: deps.signal } : {}),
    });
    if (connected) return connected;
  }
  if (!terminal || deps.signal?.aborted) return undefined;
  return deps.io.askLogin(brain);
}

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
  const credentials = await login(key, brain, options, deps);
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

/** The answer to a deletion decision: make every deletion it holds. */
function deleteAll(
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

const DELETIONS_WAIT =
  "These deletions wait for a yes: run brain vault on a terminal to decide. Nothing was deleted.";

// A second run is refused while the first still holds the folder lock.
const DELETIONS_DECLINED =
  "Nothing was deleted. You'll be asked again when you restart brain vault. In Neovim, run :Brain stop, then :Brain start. On a terminal, stop the current sync before starting another.";

const DELETE_QUESTION = "Delete these in the other place as well?";

function showDecision(io: VaultIo, decision: DeleteDecision): void {
  listed(
    io,
    "Gone from this folder, still in the brain",
    decision.localMissing,
  );
  listed(io, "Gone from the brain, still in this folder", decision.remoteGone);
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

/** How often everything is compared while the brain tells of its changes. */
const FULL_SYNC_MINUTES = 30;

/**
 * How long changes in the folder are gathered before one compare takes
 * them all: a file gone and one new with its content are then seen
 * together, as the move they are.
 */
const CHANGES_GATHERED_MS = 1_000;

/** How long after a sync failed, other than for the brain being away, it is tried again. */
const RETRY_FAILED_MS = 60_000;

/** How often it looks whether a compare is due, or the brain is back: no request of its own. */
const TICK_MS = 5_000;

/** The first and the longest wait between compares while the brain is away. */
const AWAY_FIRST_MS = 5_000;
const AWAY_LONGEST_MS = 60_000;

/** An editor's saves and syncs, heard from the start of a run, answered while it follows. */
interface Relay {
  saved?(path: string): void;
  sync?(): void;
  conflicts?(id?: number): void;
  settle?(copy: string, keep: "brain" | "mine", seen?: string): void;
  /** Settled before following started: settled once it does. */
  settleEarly: { copy: string; keep: "brain" | "mine"; seen?: string }[];
  /** Saved before following started: sent once it does. */
  savedEarly: Set<string>;
  /** A sync asked for before following started. */
  syncEarly: boolean;
}

/** A deletion decision by what it holds, so the same one is asked once. */
const decisionId = (decision: DeleteDecision): string =>
  JSON.stringify([decision.localMissing, decision.remoteGone]);

/**
 * Follow the brain and the folder until stopped: the brain's changes as the
 * drive tells of them, the folder's as they are saved, and everything
 * compared every half hour, or every five minutes while the brain cannot
 * tell of changes. One sync runs at a time. A deletion question waits on its
 * own, so syncing goes on while it is open, and what syncing tells waits
 * until it is answered.
 */
async function follow(
  running: {
    engine: SyncEngine;
    drive: DriveClient;
    vault: FolderVault;
    folder: string;
    key: string;
    brain: string;
    /** Asked or told at the first sync already. */
    decided?: DeleteDecision;
    /** Where the editor's saves and syncs go while it follows. */
    relay: Relay;
  },
  deps: VaultDeps,
): Promise<CommandResult> {
  const { engine, drive, vault, folder, key, brain } = running;
  const store = folderStateStore(folder);

  /** Held while a question is open, then told. */
  const held: string[] = [];
  let asking = false;
  const io: VaultIo = {
    ...deps.io,
    out: (line): void => {
      if (asking) held.push(line);
      else deps.io.out(line);
    },
  };
  const stopping = (): boolean => deps.signal?.aborted === true;

  io.out(`Following ${brain}. Stop with Ctrl+C.`);
  deps.io.events?.state("in-step");

  const ended: { result?: CommandResult; done?: () => void } = {};
  const over = new Promise<void>((resolveOver) => {
    ended.done = resolveOver;
  });
  const end = (result: CommandResult): void => {
    if (ended.result) return;
    ended.result = result;
    ended.done?.();
  };
  /** Whether following goes on: work can end it between two looks. */
  const following = (): boolean => ended.result === undefined;

  let queue: Promise<void> = Promise.resolve();
  let lastFull = Date.now();
  /** Why the brain could not be synced with, told once until it answers again. */
  let away: SyncReport["status"] | undefined;
  /** When the brain was away, the next compare that asks whether it is back. */
  let awayWait = AWAY_FIRST_MS;
  let awayNext = 0;
  /** Whether the compare for the watcher reaching the brain again was made. */
  let askedOnReach = false;
  /** The last failure told, so one that repeats is told once. */
  let lastFailure: string | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const decided = new Set<string>(
    running.decided ? [decisionId(running.decided)] : [],
  );

  const consider = (decision: DeleteDecision): void => {
    const id = decisionId(decision);
    if (asking || decided.has(id)) return;
    decided.add(id);
    showDecision(io, decision);
    if (!io.interactive) {
      io.out(DELETIONS_WAIT);
      return;
    }
    asking = true;
    void io.confirm(DELETE_QUESTION, deps.signal).then((yes) => {
      asking = false;
      for (const line of held.splice(0)) deps.io.out(line);
      if (ended.result) return;
      if (!yes) {
        io.out(DELETIONS_DECLINED);
        return;
      }
      void run(async () => {
        const resolved = await engine.resolveDeletes(deleteAll(decision));
        // Not made, the brain away: asked again once it is back.
        if (resolved.status !== "synced") decided.delete(id);
        return resolved;
      });
    });
  };

  /** A full compare in a minute, once, for a sync that could not be made now. */
  const retryLater = (): void => {
    if (retry !== undefined) return;
    retry = setTimeout(() => {
      retry = undefined;
      full();
    }, RETRY_FAILED_MS);
  };

  const wentAway = (report: SyncReport, message: string): void => {
    if (away === undefined) {
      awayWait = AWAY_FIRST_MS;
      askedOnReach = false;
    } else {
      awayWait = Math.min(awayWait * 2, AWAY_LONGEST_MS);
    }
    awayNext = Date.now() + awayWait;
    if (away !== report.status) io.out(message);
    away = report.status;
    deps.io.events?.state("away");
  };

  const handle = (report: SyncReport): void => {
    // A request stopped by Ctrl+C is not the brain being away.
    if (stopping()) return;
    if (report.status === "no-drive") {
      wentAway(
        report,
        `${brain} does not show its drive for now. It is asked again shortly.`,
      );
      return;
    }
    if (report.status === "offline" || report.status === "unavailable") {
      wentAway(report, stopped(report, brain)?.message ?? "");
      return;
    }
    const failed = stopped(report, brain);
    if (failed) {
      end(failed);
      return;
    }
    if (away !== undefined) {
      io.out(`${brain} answers again.`);
      away = undefined;
      // Saved while it was away: up now, unless this was everything compared.
      if (report.scope !== undefined) full();
    }
    lastFailure = undefined;
    // An editor has the moves in the report itself.
    if (!io.events) {
      listed(
        io,
        "Moved in the brain",
        report.moved.map(({ from, to }) => `${from} → ${to}`),
      );
    }
    showReport(io, report);
    if (report.decision) consider(report.decision);
    // After every sync: one may have made, settled or moved a conflict, or
    // found its copy deleted by hand.
    running.relay.conflicts?.();
  };

  /** Run engine work after the work before it, and tell what came of it. */
  const run = (work: () => Promise<SyncReport | void>): Promise<void> => {
    queue = queue.then(async () => {
      if (ended.result) return;
      try {
        deps.io.events?.state("syncing");
        const report = await work();
        if (report) handle(report);
        if (away === undefined && following()) {
          deps.io.events?.state("in-step");
        }
      } catch (error) {
        if (stopping()) return;
        // One file that cannot be read, or a brain that answered with an
        // error: told once, and everything compared again in a minute.
        const message = getErrorMessage(error);
        if (message !== lastFailure) {
          io.out(`A sync failed (${message}). It is tried again in a minute.`);
        }
        deps.io.events?.state("retrying");
        lastFailure = message;
        retryLater();
      }
    });
    return queue;
  };

  const full = (): void => {
    lastFull = Date.now();
    // Watching again, should the watcher have given up on the brain.
    follower.follow(key);
    void run(() => engine.sync());
  };

  const follower = new ChangeFollower({
    watch: (_key, onChange, onReset): Watching => {
      // It synced before it began to watch: what changed in between is
      // compared once the watcher has its first cursor.
      const watcher = new ChangeWatcher({
        drive,
        onChange,
        onReset,
        compareAtFirstCursor: true,
      });
      watcher.start();
      return watcher;
    },
    syncTypes: (types): Promise<void> => run(() => engine.syncTypes(types)),
    fullSync: full,
  });
  follower.follow(key);

  let gathered: ReturnType<typeof setTimeout> | undefined;
  const compareSoon = (): void => {
    if (gathered !== undefined) clearTimeout(gathered);
    gathered = setTimeout(() => {
      gathered = undefined;
      full();
    }, CHANGES_GATHERED_MS);
  };

  const rootThere = async (): Promise<boolean> =>
    stat(folder).then(
      (found) => found.isDirectory(),
      () => false,
    );
  const gone = (): void =>
    end(needs(`${folder} is gone. Stopped following ${brain}.`));

  const settle = async (path: string): Promise<void> => {
    if (ended.result) return;
    if (!(await rootThere())) {
      gone();
      return;
    }
    // A folder made: its files are told of one by one.
    if (await vault.isFolder(path)) return;
    const known = (await store.load()).paths[path];
    if (await vault.exists(path)) {
      if (known !== undefined) {
        await run(() => engine.syncFile(path));
        return;
      }
      // New here, or the new half of a move: a compare tells which.
      compareSoon();
      return;
    }
    // Moved to its trash by this vault, because the brain deleted it.
    if (vault.isOwnRemoval(path)) return;
    // Deleted, or moved away: a compare tells which. Not a file it syncs
    // (a folder moved away, say): the compare finds what went with it.
    if (known !== undefined) await run(() => engine.noteDeleted(path));
    compareSoon();
  };

  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const later = (path: string): void => {
    const previous = timers.get(path);
    if (previous !== undefined) clearTimeout(previous);
    timers.set(
      path,
      // Once the person has stopped typing in it.
      setTimeout(() => {
        timers.delete(path);
        settle(path).catch((error: unknown) => {
          io.out(
            `A change in ${path} could not be looked at (${getErrorMessage(error)}). It is compared again in a minute.`,
          );
          retryLater();
        });
      }, BUSY_MS + 500),
    );
  };
  // Every change heard goes to the engine, which tells a save from its own
  // write by the file's hash: a time window would miss a save made just
  // after a download.
  const watching = watchFolder(folder, {
    onPath: later,
    onRoot: () => {
      void rootThere().then((there) => {
        if (!there) gone();
      });
    },
  });

  const every = setInterval(() => {
    const now = Date.now();
    const watching = follower.state();
    if (away !== undefined) {
      // Away: asked again once the watcher reaches the brain, then more
      // slowly each time while it still cannot be synced with.
      const reached = watching === "watching" && !askedOnReach;
      if (reached || now >= awayNext) {
        askedOnReach ||= reached;
        awayNext = now + awayWait;
        full();
      }
      return;
    }
    if (fullSyncDue(now, lastFull, FULL_SYNC_MINUTES, watching)) full();
  }, TICK_MS);

  // An editor's commands: its unsaved files, a save it made, a sync, a stop.
  running.relay.saved = (path): void => {
    const waiting = timers.get(path);
    if (waiting !== undefined) clearTimeout(waiting);
    timers.delete(path);
    settle(path).catch(() => retryLater());
  };
  running.relay.sync = full;
  /** Tell an editor the conflicts waiting for a choice. */
  const tellConflicts = (id?: number): void => {
    if (!deps.io.events) return;
    void run(async () => {
      const open = await engine.openConflicts();
      deps.io.events?.conflicts(
        open.map(({ path, copy, flavor, seen }) => ({
          path,
          copy,
          flavor,
          ...(seen ? { seen } : {}),
        })),
        id,
      );
    });
  };
  running.relay.conflicts = tellConflicts;
  running.relay.settle = (copy, keep, seen): void => {
    void run(async () => {
      const fresh = (await engine.openConflicts()).find(
        (conflict) => conflict.copy === copy,
      );
      if (!fresh) {
        deps.io.events?.settled({ copy, keep, done: false, reason: "gone" });
        return;
      }
      const { path } = fresh;
      // The person's version goes into a file the editor holds unsaved: not.
      if (keep === "mine" && vault.holdsUnsaved(path)) {
        deps.io.events?.settled({
          path,
          copy,
          keep,
          done: false,
          reason: "unsaved",
        });
        return;
      }
      // As the editor was shown it: a file changed since is not replaced.
      const shown = seen === undefined ? fresh : { ...fresh, seen };
      const report = await engine.settleConflict(shown, keep);
      const changed = report.notices.some(
        (notice) => notice.kind === "conflict-changed",
      );
      deps.io.events?.settled({
        path,
        copy,
        keep,
        done: !changed,
        ...(changed ? { reason: "changed" as const } : {}),
      });
      return report;
    });
    tellConflicts();
  };
  tellConflicts();
  // What the editor saved or asked for while the first sync ran.
  for (const path of running.relay.savedEarly) running.relay.saved(path);
  running.relay.savedEarly.clear();
  for (const early of running.relay.settleEarly) {
    running.relay.settle(early.copy, early.keep, early.seen);
  }
  running.relay.settleEarly = [];
  if (running.relay.syncEarly) full();
  running.relay.syncEarly = false;

  const stop = (): void => end({ success: true });
  if (deps.signal?.aborted) stop();
  deps.signal?.addEventListener("abort", stop, { once: true });

  await over;
  delete running.relay.saved;
  delete running.relay.sync;
  delete running.relay.conflicts;
  delete running.relay.settle;
  watching.close();
  follower.stop();
  clearInterval(every);
  for (const timer of timers.values()) clearTimeout(timer);
  if (gathered !== undefined) clearTimeout(gathered);
  if (retry !== undefined) clearTimeout(retry);
  deps.signal?.removeEventListener("abort", stop);
  // The sync that is running finishes, or ends with its stopped request.
  await queue;
  asking = false;
  for (const line of held.splice(0)) deps.io.out(line);
  deps.io.events?.state("stopped");
  deps.io.out("Stopped.");
  return ended.result ?? { success: true };
}
