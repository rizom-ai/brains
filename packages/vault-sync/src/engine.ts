import {
  DriveAuthError,
  DriveMissingError,
  DriveOfflineError,
  DriveUnavailableError,
} from "./drive-errors";
import type { CommentAction } from "./drive-comments";
import type { DriveClient } from "./drive-client";
import { getErrorMessage } from "@brains/utils/error";
import { BrainQueries } from "./brain-queries";
import type {
  AskAnswer,
  BrainsAnswer,
  CommentAnswer,
  CommentsAnswer,
  PublishAnswer,
  RelatedAnswer,
  ResolveAnswer,
  SearchAnswer,
} from "./brain-answers";
import { fileMachine, fileState, isRenaming } from "./file-state";
import { FileTransfer } from "./file-transfer";
import { sha256Hex, textOf } from "./hash";
import { imageFilesOf } from "./images";
import type { GeneratedFiles } from "./generated";
import {
  IMAGE_FOLDER,
  extensionOf,
  isReadOnlyPath,
  isSyncedType,
  OTHER_BRAIN_MARK,
  placementOf,
  type Placement,
} from "./paths";
import type { StateStore, SyncState } from "./state";
import type { Context, LocalFile, Remote } from "./sync-context";
import {
  newReport,
  type DeleteDecision,
  type FileMark,
  type FirstSyncPlan,
  type Notice,
  type OpenConflict,
  type SyncReport,
} from "./sync-report";
import { NOTE_TYPE, SyncListing, isWanted, localFile } from "./sync-listing";
import { VaultFilesWriter } from "./vault-files-writer";
import { VaultMoves, movedConflicts } from "./vault-moves";
import { isBehindLink, type SyncVault } from "./vault";

/** How many files are fetched at once: a far brain answers each one slowly. */
export const DOWNLOADS_AT_ONCE = 6;

/** How many deletions one sync makes before it asks first. */
export const DELETE_LIMIT = 5;

/** Why a file the person put under another brain's folder stays in the vault. */
const READ_ONLY_REASON =
  "Another brain's entries are read-only here: a file of your own goes elsewhere in the vault.";

export interface SyncEngineOptions {
  vault: SyncVault;
  drive: DriveClient;
  store: StateStore;
  /** Files the editor wants for the brain's types; none when not given. */
  generated?: GeneratedFiles;
  now?: () => Date;
}

/**
 * Keeps a vault and a brain in step. The brain's structure leads: notes are
 * the vault's top-level files, every other entry sits in its type's folder,
 * and anything else stays in the vault only. A version is told by the hash
 * of the vault's file and by the brain's ETag, never by size or time. An
 * edit made in both places is never lost.
 */
export class SyncEngine {
  private readonly vault: SyncVault;
  private readonly drive: DriveClient;
  private readonly store: StateStore;
  private readonly generated: GeneratedFiles | undefined;
  private readonly now: () => Date;
  /** Every operation runs after the one before: a sync never runs twice at once. */
  private queue: Promise<unknown> = Promise.resolve();
  private syncSupported = false;
  private readonly queries: BrainQueries;
  private readonly transfer: FileTransfer;
  private readonly listing: SyncListing;
  private readonly moves: VaultMoves;
  private readonly vaultFiles: VaultFilesWriter;

  constructor(options: SyncEngineOptions) {
    this.vault = options.vault;
    this.drive = options.drive;
    this.store = options.store;
    this.generated = options.generated;
    this.now = options.now ?? ((): Date => new Date());
    this.queries = new BrainQueries(this.vault, this.drive, this.store);
    this.transfer = new FileTransfer(
      this.vault,
      this.drive,
      this.store,
      this.now,
    );
    this.listing = new SyncListing(this.vault, this.drive, (path, types) =>
      this.place(path, types),
    );
    this.moves = new VaultMoves(
      this.vault,
      this.drive,
      this.store,
      (path, types) => this.place(path, types),
    );
    this.vaultFiles = new VaultFilesWriter(
      this.vault,
      this.drive,
      this.generated,
    );
  }

  /** Where a path belongs, with the generated files' folder kept to the vault. */
  private place(path: string, types: ReadonlySet<string>): Placement {
    return placementOf(
      path,
      types,
      this.generated ? [this.generated.folder] : [],
    );
  }

  private exclusive<T>(work: () => Promise<T>): Promise<T> {
    const run = this.queue.then(work, work);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** Whether the brain has the sync endpoints; asked until it has, then known. */
  private async supported(): Promise<boolean> {
    this.syncSupported ||= await this.drive.supportsSync();
    return this.syncSupported;
  }

  /** A full sync: list the brain, compare every file, make each change. */
  sync(): Promise<SyncReport> {
    return this.exclusive(() =>
      this.guarded(async (context) => {
        await this.forgetRemovedCopies(context.state);
        await this.tellSettled(context.state);
        const remote = await this.listing.listRemote(context);
        if (!context.state.initialized) {
          context.report.status = "first-sync";
          context.report.firstSync = await this.planFirstSync(context, remote);
          return;
        }
        await this.vaultFiles.writeVaultFiles(context);
        await this.moves.replayRenames(context);
        const local = await this.listing.scanLocal(context);
        await this.reconcile(context, remote, local);
      }),
    );
  }

  /**
   * A sync of only the types the brain said changed ("note" is the vault's
   * root): their folders are listed and compared, and every other file is
   * left exactly as it is.
   */
  syncTypes(types: readonly string[]): Promise<SyncReport> {
    return this.exclusive(() =>
      this.guarded(async (context) => {
        if (!context.state.initialized) {
          context.report.status = "first-sync";
          return;
        }
        // Only types the vault holds: the brain's own, like its conflict
        // records, change without anything here to fetch.
        // Another brain's entries changed: every folder of theirs, "@".
        const held = new Set([
          NOTE_TYPE,
          OTHER_BRAIN_MARK,
          ...context.state.typeFolders,
        ]);
        const wanted = new Set(
          types.filter((type) => held.has(type) && isSyncedType(type)),
        );
        context.report.scope = [...wanted];
        if (wanted.size === 0) return;
        const inScope = (path: string): boolean => {
          const slash = path.indexOf("/");
          return isWanted(wanted, slash < 0 ? NOTE_TYPE : path.slice(0, slash));
        };
        const remote = await this.listing.listRemote(context, wanted);
        await this.moves.replayRenames(context);
        const local = await this.listing.scanLocal(context);
        await this.reconcile(context, remote, local, inScope);
      }),
    );
  }

  /** The first sync of a vault, after the person said yes to its plan. */
  applyFirstSync(): Promise<SyncReport> {
    return this.exclusive(() =>
      this.guarded(async (context) => {
        const remote = await this.listing.listRemote(context);
        // Said yes again: the first sync was made, and this is a sync.
        if (context.state.initialized) {
          await this.moves.replayRenames(context);
          await this.reconcile(
            context,
            remote,
            await this.listing.scanLocal(context),
          );
          return;
        }
        const plan = await this.planFirstSync(context, remote);
        const local = await this.listing.scanLocal(context);
        for (const path of plan.agreed) {
          const file = local.get(path);
          const etag = remote.files.get(path);
          if (file && etag)
            await this.transfer.record(context, path, etag, file);
        }
        for (const path of plan.replace) {
          // The vault's version is copied aside, never moved: a move would
          // point other notes' links at the copy. The brain's takes its place.
          const file = local.get(path);
          if (!file) continue;
          // The person chooses between the two when they have a moment.
          await this.transfer.setAside(context, path, file, undefined);
        }
        await this.together(plan.download, (path) =>
          this.transfer.download(context, path, undefined),
        );
        for (const path of plan.upload) {
          const file = local.get(path);
          if (file)
            await this.transfer.upload(context, path, file, { ifAbsent: true });
        }
        context.state.initialized = true;
        await this.vaultFiles.writeVaultFiles(context);
        context.report.status = "synced";
      }),
    );
  }

  /** Upload one file the person saved, without listing the brain. */
  syncFile(path: string): Promise<SyncReport> {
    return this.exclusive(() =>
      this.guarded(async (context) => {
        if (!context.state.initialized) {
          context.report.status = "first-sync";
          return;
        }
        // One file, and no type compared: what is known of the rest stands.
        context.report.scope = [];
        await this.moves.replayRenames(context);
        if (this.vault.isBusy(path)) return;
        await this.uploadChanged(context, path);
      }),
    );
  }

  /** Upload one file when it differs from the version last agreed on. */
  private async uploadChanged(context: Context, path: string): Promise<void> {
    const placement = this.place(path, context.types);
    if (placement.kind !== "synced" || isReadOnlyPath(path)) return;
    const stat = await this.vault.stat(path);
    if (!stat) {
      // There, and no file: a link, which is named as a full sync names it.
      if (await this.vault.exists(path))
        await this.listing.findLinks(context, path);
      return;
    }
    const bytes = await this.vault.read(path);
    const file = localFile(placement.flavor, stat, bytes);
    const hash = await sha256Hex(bytes);
    const known = context.state.paths[path];
    // The brain is not listed: compared with its version last agreed on.
    const found = fileState(path, context.state, {
      known,
      etag: known?.etag,
      file: { hash },
    });
    if (!fileMachine.can(found, "send")) return;
    await this.transfer.loadVaultImages(context);
    await this.transfer.upload(
      context,
      path,
      { ...file, hash },
      known ? { ifMatch: known.etag } : { ifAbsent: true },
    );
  }

  /** Search the brain; see {@link BrainQueries.search}. */
  search(
    query: string,
    limit: number,
    options: { brains?: string | undefined } = {},
  ): Promise<SearchAnswer> {
    return this.queries.search(query, limit, options);
  }

  /** The entries the brain holds nearest to a file; see {@link BrainQueries.related}. */
  related(
    path: string,
    limit?: number,
    options: { brains?: string | undefined } = {},
  ): Promise<RelatedAnswer> {
    return this.queries.related(path, limit, options);
  }

  /** The brains a note may link to; see {@link BrainQueries.brains}. */
  brains(): Promise<BrainsAnswer> {
    return this.queries.brains();
  }

  /** Where another brain's entry is; see {@link BrainQueries.resolve}. */
  resolve(
    address: string,
    options: { readable?: boolean } = {},
  ): Promise<ResolveAnswer> {
    return this.queries.resolve(address, options);
  }

  /** Ask the brain a question; see {@link BrainQueries.ask}. */
  ask(input: {
    question: string;
    conversation?: string;
    path?: string;
  }): Promise<AskAnswer> {
    return this.queries.ask(input);
  }

  /** Say yes or no to a change the brain waits to make. */
  answerAsk(input: {
    conversation: string;
    approval: string;
    confirmed: boolean;
  }): Promise<AskAnswer> {
    return this.queries.answerAsk(input);
  }

  /** The comments on the entry a file is; see {@link BrainQueries.comments}. */
  comments(path: string): Promise<CommentsAnswer> {
    return this.queries.comments(path);
  }

  /** Open a thread, or do something with one; see {@link BrainQueries.comment}. */
  comment(path: string, action: CommentAction): Promise<CommentAnswer> {
    return this.queries.comment(path, action);
  }

  /**
   * Publish the entry a file is, now. What the person changed in the file
   * goes up first, so the brain publishes the text they see; the brain then
   * decides whether it may be published, and its reason is passed on.
   */
  publish(path: string): Promise<PublishAnswer> {
    return this.exclusive(async () => {
      let answer: PublishAnswer = { status: "not-in-brain" };
      const report = await this.guarded(async (context) => {
        if (!context.state.initialized) return;
        await this.moves.replayRenames(context);
        await this.uploadChanged(context, path);
        if (isRenaming(context.state, path)) {
          answer = {
            status: "unsent",
            reason: "The brain has not made the file's rename yet.",
          };
          return;
        }
        // Asked only for a file the brain holds, as the version here.
        const known = context.state.paths[path];
        if (!known) return;
        const { notices, issues, localOnly } = context.report;
        if (
          notices.some(
            (notice) => notice.kind === "conflict" && notice.path === path,
          )
        ) {
          answer = { status: "conflict" };
          return;
        }
        const refused = [...issues, ...localOnly].find((note) =>
          isBehindLink([note.path], path),
        );
        if (refused) {
          answer = { status: "unsent", reason: refused.reason };
          return;
        }
        // Typed in while it went up: the brain holds an earlier text.
        const now = (await this.vault.stat(path))
          ? await sha256Hex(await this.vault.read(path))
          : undefined;
        if (now !== known.hash) {
          answer = {
            status: "unsent",
            reason: "The file changed while it was being sent.",
          };
          return;
        }
        const outcome = await this.drive.publish(path);
        answer =
          outcome.status === "unsupported" ? { status: "old-brain" } : outcome;
      });
      if (
        report.status === "offline" ||
        report.status === "unavailable" ||
        report.status === "signed-out"
      ) {
        return { status: report.status };
      }
      if (report.status === "old-brain" || report.status === "no-drive") {
        return { status: "old-brain" };
      }
      return answer;
    });
  }

  /**
   * The mark of every file the brain has a say about, by path. Told from
   * what was recorded at the last sync and each file's size and time: no
   * file is read, so this is cheap enough to ask after every change.
   */
  fileMarks(): Promise<Record<string, FileMark>> {
    return this.exclusive(async () => {
      const state = await this.store.load();
      const types = new Set(state.typeFolders);
      const conflicted = new Set(state.conflicts.map((one) => one.path));
      const marked = await Promise.all(
        (await this.vault.listFiles()).map(
          async (path): Promise<[string, FileMark] | undefined> => {
            const placement = this.place(path, types);
            if (placement.kind === "ignored") return undefined;
            if (placement.kind === "local") return [path, "local"];
            if (conflicted.has(path)) return [path, "conflict"];
            const known = state.paths[path];
            const stat = known && (await this.vault.stat(path));
            return [
              path,
              stat && known.size === stat.size && known.mtime === stat.mtime
                ? "synced"
                : "waiting",
            ];
          },
        ),
      );
      return Object.fromEntries(marked.filter((mark) => mark !== undefined));
    });
  }

  /**
   * The conflicts waiting for the person, each with both versions. One whose
   * copy is no longer in the Conflicts folder was dealt with by hand.
   */
  openConflicts(): Promise<OpenConflict[]> {
    return this.exclusive(async () => {
      const state = await this.store.load();
      const open = await Promise.all(
        state.conflicts.map(
          async ({ path, copy }): Promise<OpenConflict | undefined> => {
            if (!(await this.vault.stat(copy))) return undefined;
            const flavor = extensionOf(path) === ".md" ? "text" : "file";
            const current = (await this.vault.stat(path))
              ? await this.vault.read(path)
              : undefined;
            return {
              path,
              copy,
              flavor,
              ...(current && { seen: await sha256Hex(current) }),
              ...(flavor === "text" && {
                ...(current && { brains: textOf(current) }),
                yours: textOf(await this.vault.read(copy)),
              }),
            };
          },
        ),
      );
      return open.filter((conflict) => conflict !== undefined);
    });
  }

  /**
   * The person chose a version of a conflict as it was shown to them.
   * Keeping the brain's removes the copy; keeping theirs puts the copy's
   * content in the file, which then goes to the brain as any edit does.
   * Either way the brain's Inbox entry is dismissed. The choice is made in
   * the vault at once; what the brain has to hear waits for the next sync
   * when it cannot be reached.
   *
   * Their version replaces only the file they were shown: one that changed
   * since, by a sync or by their own typing, is left as it is, and the
   * conflict stays for them to compare again.
   */
  settleConflict(
    shown: OpenConflict,
    keep: "brain" | "mine",
  ): Promise<SyncReport> {
    return this.exclusive(async () => {
      // No type was compared: what is known of every other file stands.
      const untouched = (notices: Notice[] = []): SyncReport => ({
        ...newReport(),
        scope: [],
        notices,
      });
      const state = await this.store.load();
      const conflict = state.conflicts.find((one) => one.copy === shown.copy);
      if (!conflict) return untouched();
      const { path, copy } = conflict;
      const hasCopy = await this.vault.exists(copy);
      if (keep === "mine" && hasCopy) {
        const current = (await this.vault.stat(path))
          ? await sha256Hex(await this.vault.read(path))
          : undefined;
        if (current !== shown.seen) {
          return untouched([{ kind: "conflict-changed", path }]);
        }
        await this.vault.write(path, await this.vault.read(copy));
        // Back, if the person had deleted it: it is not to be deleted.
        state.deletes = state.deletes.filter((deleted) => deleted !== path);
      }
      state.conflicts = state.conflicts.filter((one) => one.copy !== copy);
      if (conflict.conflictId !== undefined) {
        state.settled.push(conflict.conflictId);
      }
      // Recorded before the copy goes: a copy left behind by a crash is a
      // file in a folder, where a conflict left behind would ask again.
      await this.store.save(state);
      if (hasCopy) await this.vault.trash(copy);
      const report = await this.guarded(async (context) => {
        // Dismissed before the upload: an upload that loses again is kept
        // as a conflict of its own.
        await this.tellSettled(context.state);
        if (keep === "mine" && context.state.initialized) {
          // A rename still to be made in the brain is made first, so the
          // file goes to the note it is and not to a new one.
          await this.moves.replayRenames(context);
          await this.uploadChanged(context, path);
        }
      });
      return { ...report, scope: [] };
    });
  }

  /**
   * A conflict whose copy the person removed by hand is settled for the
   * brain's version: its Inbox entry goes as it does for that choice.
   */
  private async forgetRemovedCopies(state: SyncState): Promise<void> {
    const checked = await Promise.all(
      state.conflicts.map(async (conflict) => ({
        conflict,
        waiting: await this.vault.exists(conflict.copy),
      })),
    );
    state.conflicts = checked
      .filter(({ waiting }) => waiting)
      .map(({ conflict }) => conflict);
    state.settled.push(
      ...checked
        .filter(({ waiting }) => !waiting)
        .map(({ conflict }) => conflict.conflictId)
        .filter((conflictId) => conflictId !== undefined),
    );
  }

  /**
   * Dismiss the Inbox entries of conflicts settled here. Whatever the brain
   * answers, it is told once: a brain that cannot be told, or refuses,
   * keeps its entry for the Inbox. One that cannot be reached, or cannot
   * settle anything for now, is told at a later sync, and the sync it could
   * not answer goes on.
   */
  private async tellSettled(state: SyncState): Promise<void> {
    for (const conflictId of [...state.settled]) {
      try {
        await this.drive.settleConflict(conflictId);
      } catch (error) {
        if (error instanceof DriveUnavailableError) return;
        throw error;
      }
      state.settled = state.settled.filter((id) => id !== conflictId);
    }
  }

  /** The person deleted a file in the vault: its entry goes at the next sync. */
  noteDeleted(path: string): Promise<void> {
    return this.exclusive(async () => {
      const state = await this.store.load();
      // Another brain's entry is not this person's to delete: it comes back.
      if (isReadOnlyPath(path)) return;
      if (!state.paths[path] || state.deletes.includes(path)) return;
      state.deletes.push(path);
      await this.store.save(state);
    });
  }

  /** The person renamed a file in the vault: the brain follows at the next sync. */
  noteRenamed(from: string, to: string): Promise<void> {
    return this.exclusive(async () => {
      const state = await this.store.load();
      // A conflict waiting on the file is still about it under its new name.
      const followed = state.conflicts.some((one) => one.path === from);
      state.conflicts = movedConflicts(state.conflicts, from, to);
      const pending = state.renames.some((rename) => rename.to === from);
      const known =
        (state.paths[from] !== undefined || pending) && !isReadOnlyPath(from);
      if (known) state.renames.push({ from, to });
      if (known || followed) await this.store.save(state);
    });
  }

  /** The person's answer to deletions a sync did not make on its own. */
  resolveDeletes(answer: {
    localMissing?: { paths: string[]; action: "delete" | "restore" };
    remoteGone?: { paths: string[]; action: "trash" | "keep" };
  }): Promise<SyncReport> {
    return this.exclusive(() =>
      this.guarded(async (context) => {
        const missing = answer.localMissing;
        if (missing?.action === "restore") {
          await this.together(missing.paths, (path) =>
            this.transfer.download(context, path, undefined),
          );
        } else {
          for (const path of missing?.paths ?? []) {
            await this.transfer.deleteInBrain(context, path);
          }
        }
        const gone = answer.remoteGone;
        if (gone?.action === "keep")
          await this.transfer.loadVaultImages(context);
        for (const path of gone?.paths ?? []) {
          if (gone?.action === "trash") {
            await this.vault.trash(path);
            delete context.state.paths[path];
            context.report.trashed.push(path);
          } else {
            // Kept: the file is the vault's again, and goes back to the brain.
            delete context.state.paths[path];
            const placement = this.place(path, context.types);
            const stat = await this.vault.stat(path);
            if (placement.kind === "synced" && stat) {
              const bytes = await this.vault.read(path);
              await this.transfer.upload(
                context,
                path,
                {
                  ...localFile(placement.flavor, stat, bytes),
                  hash: await sha256Hex(bytes),
                },
                { ifAbsent: true },
              );
            }
          }
        }
      }),
    );
  }

  /**
   * Run with the stored state, save it whatever happens, and turn the drive's
   * failures into a status: nothing more is changed once one is met.
   */
  private async guarded(
    work: (context: Context) => Promise<void>,
  ): Promise<SyncReport> {
    const state = await this.store.load();
    const context: Context = {
      state,
      report: newReport(),
      types: new Set(state.typeFolders),
      imageFiles: imageFilesOf(Object.keys(state.paths)),
      vaultImages: new Set(),
      vanished: new Set(),
      links: [],
    };
    try {
      // An older brain would hold saves back and refuse renames: nothing is
      // read, planned or written against one.
      if (await this.supported()) {
        await work(context);
      } else {
        context.report.status = "old-brain";
      }
    } catch (error) {
      if (error instanceof DriveOfflineError) {
        context.report.status = "offline";
      } else if (error instanceof DriveUnavailableError) {
        context.report.status = "unavailable";
      } else if (error instanceof DriveAuthError) {
        context.report.status = "signed-out";
      } else if (error instanceof DriveMissingError) {
        context.report.status = "no-drive";
      } else {
        throw error;
      }
    } finally {
      state.deletes = state.deletes.filter((path) => state.paths[path]);
      await this.store.save(state);
    }
    return context.report;
  }

  private async planFirstSync(
    context: Context,
    remote: Remote,
  ): Promise<FirstSyncPlan> {
    const local = await this.listing.scanLocal(context);
    const plan: FirstSyncPlan = {
      download: [],
      upload: [],
      agreed: [],
      replace: [],
      localOnly: context.report.localOnly,
    };
    for (const path of remote.files.keys()) {
      if (isBehindLink(context.links, path)) continue;
      const file = local.get(path);
      if (!file) {
        plan.download.push(path);
        continue;
      }
      const stored = await this.drive.get(path);
      const same =
        stored !== undefined &&
        (await this.transfer.sameAsVault(context, file, stored.bytes));
      (same ? plan.agreed : plan.replace).push(path);
    }
    for (const path of local.keys()) {
      // A file of its own under another brain's folder stays in the vault.
      if (!remote.files.has(path) && !isReadOnlyPath(path))
        plan.upload.push(path);
    }
    return plan;
  }

  /** Compare every path known to either side, and make each change. */
  private async reconcile(
    context: Context,
    remote: Remote,
    scanned: Map<string, LocalFile>,
    /** Only these paths, when given: the rest was not listed. */
    inScope: (path: string) => boolean = (): boolean => true,
  ): Promise<void> {
    // A move the brain refused was undone in the vault: listed again.
    const local = (await this.moves.pairMoves(
      context,
      remote,
      scanned,
      inScope,
    ))
      ? await this.listing.scanLocal(context)
      : scanned;
    const { state } = context;
    const paths = [
      ...new Set([
        ...Object.keys(state.paths),
        ...remote.files.keys(),
        ...local.keys(),
      ]),
    ]
      .filter(inScope)
      .sort(
        // Images first: a note that embeds a new image needs it in the brain.
        (left, right) =>
          Number(!left.startsWith(`${IMAGE_FOLDER}/`)) -
            Number(!right.startsWith(`${IMAGE_FOLDER}/`)) ||
          left.localeCompare(right),
      );
    const localMissing: string[] = [];
    const seenDeletes: string[] = [];
    const remoteGone: string[] = [];
    // Files that only need fetching, gathered to be fetched several at once.
    const downloads: { path: string; file: LocalFile | undefined }[] = [];

    for (const path of paths) {
      // A rename waiting for the brain: neither name is compared until it is made.
      if (isRenaming(state, path)) continue;
      // Gone while the vault was read: what became of it is not known yet.
      if (context.vanished.has(path)) continue;
      if (isBehindLink(context.links, path)) continue;
      const known = state.paths[path];
      const etag = remote.files.get(path);
      const file = local.get(path);
      // A file being typed in is never written into: unless it has an edit
      // to send, it is left for the next sync. Sending one only writes back
      // over the text it sent.
      const editedHere = file !== undefined && file.hash !== known?.hash;
      // A file that is there again was not deleted after all.
      if (file !== undefined && state.deletes.includes(path)) {
        state.deletes = state.deletes.filter((marked) => marked !== path);
      }
      if (this.vault.isBusy(path) && !editedHere) continue;
      try {
        if (isReadOnlyPath(path)) {
          this.mirror(
            context,
            path,
            { known, etag, file },
            downloads,
            remoteGone,
          );
          continue;
        }
        const found = fileState(path, state, { known, etag, file });
        if (found === "met" && file && etag !== undefined) {
          await this.transfer.meetNew(context, path, file, etag);
        } else if (fileMachine.can(found, "send") && file) {
          // Over the version it was edited from; when that moved on, the
          // brain keeps this one as a conflict.
          await this.transfer.upload(
            context,
            path,
            file,
            known && found !== "new-here"
              ? { ifMatch: known.etag }
              : { ifAbsent: true },
          );
        } else if (found === "missing-here") {
          localMissing.push(path);
        } else if (found === "deleted-here") {
          seenDeletes.push(path);
        } else if (found === "deleted-in-brain") {
          remoteGone.push(path);
        } else if (fileMachine.can(found, "fetch")) {
          downloads.push({ path, file });
        } else if (found === "gone") {
          delete state.paths[path];
        }
      } catch (error) {
        this.fileFailed(context, path, error);
      }
    }

    await this.together(downloads, async ({ path, file }) => {
      try {
        await this.transfer.download(context, path, file);
      } catch (error) {
        this.fileFailed(context, path, error);
      }
    });

    const decision: DeleteDecision = { localMissing, remoteGone: [] };
    if (seenDeletes.length > DELETE_LIMIT) {
      decision.localMissing.push(...seenDeletes);
    } else {
      for (const path of seenDeletes)
        await this.transfer.deleteInBrain(context, path);
    }
    if (remoteGone.length > DELETE_LIMIT) {
      decision.remoteGone = remoteGone;
    } else {
      for (const path of remoteGone) {
        await this.vault.trash(path);
        delete state.paths[path];
        context.report.trashed.push(path);
      }
    }
    if (decision.localMissing.length > 0 || decision.remoteGone.length > 0) {
      context.report.decision = decision;
    }
  }

  /**
   * Another brain's entry, which the vault holds as the brain does: a
   * version changed or deleted here is fetched again, one the brain no
   * longer holds goes, and a file the brain never held stays in the vault
   * alone. Nothing is sent to the brain.
   */
  private mirror(
    context: Context,
    path: string,
    seen: {
      known: SyncState["paths"][string] | undefined;
      etag: string | undefined;
      file: LocalFile | undefined;
    },
    downloads: { path: string; file: LocalFile | undefined }[],
    remoteGone: string[],
  ): void {
    const { known, etag, file } = seen;
    const { state } = context;
    state.deletes = state.deletes.filter((marked) => marked !== path);
    if (etag === undefined) {
      if (known && file) remoteGone.push(path);
      else if (known) delete state.paths[path];
      else if (file) {
        context.report.localOnly.push({ path, reason: READ_ONLY_REASON });
      }
      return;
    }
    if (file?.hash !== known?.hash || etag !== known?.etag) {
      downloads.push({ path, file });
    }
  }

  /**
   * One file's failure is listed and the sync goes on, unless it is the
   * brain itself that is away or refusing: that ends the sync.
   */
  private fileFailed(context: Context, path: string, error: unknown): void {
    if (
      error instanceof DriveOfflineError ||
      error instanceof DriveUnavailableError ||
      error instanceof DriveAuthError
    ) {
      throw error;
    }
    context.report.issues.push({ path, reason: getErrorMessage(error) });
  }

  /**
   * Do the same work for many files, several at once. Every one of a group
   * finishes before a failure ends the rest, so nothing is still running
   * when the sync's state is saved.
   */
  private async together<T>(
    items: readonly T[],
    work: (item: T) => Promise<unknown>,
  ): Promise<void> {
    const groups = Array.from(
      { length: Math.ceil(items.length / DOWNLOADS_AT_ONCE) },
      (_, index) =>
        items.slice(index * DOWNLOADS_AT_ONCE, (index + 1) * DOWNLOADS_AT_ONCE),
    );
    for (const group of groups) {
      const results = await Promise.allSettled(group.map(work));
      const failed = results.find((result) => result.status === "rejected");
      if (failed?.status === "rejected") throw failed.reason;
    }
  }
}
