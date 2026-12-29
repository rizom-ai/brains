import { stat } from "node:fs/promises";
import {
  COMMENT_TYPE,
  ChangeFollower,
  ChangeWatcher,
  fullSyncDue,
  type DeleteDecision,
  type DriveClient,
  type SyncEngine,
  type SyncReport,
  type Watching,
} from "@brains/vault-sync";
import {
  BUSY_MS,
  folderStateStore,
  watchFolder,
  type FolderVault,
} from "@brains/vault-sync/folder";
import { getErrorMessage } from "@brains/utils/error";
import type { CommandResult } from "../lib/command-result";
import { followMachine, type Following } from "./vault-follow-state";
import type { VaultDeps, VaultIo } from "./vault-io";
import {
  DELETE_QUESTION,
  DELETIONS_DECLINED,
  DELETIONS_WAIT,
  deleteAll,
  listed,
  needs,
  showDecision,
  showReport,
  stopped,
} from "./vault-messages";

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
export interface Relay {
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
export async function follow(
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

  let current: Following = { state: "in-step" };
  /** How it stands now: work can change it between two looks. */
  const standing = (): Following => current;
  const enter = (next: Following): void => {
    if (current.state === "retrying") clearTimeout(current.timer);
    current = next;
  };
  const tellState = (): void => deps.io.events?.state(current.state);
  tellState();

  const { promise: over, resolve: ended } = Promise.withResolvers<void>();
  const end = (result: CommandResult): void => {
    if (!followMachine.can(current.state, "stop")) return;
    enter({ state: "stopped", result });
    ended();
  };
  /** Whether following goes on. */
  const following = (): boolean => standing().state !== "stopped";

  let queue: Promise<void> = Promise.resolve();
  let lastFull = Date.now();
  /** The last failure told, so one that repeats is told once. */
  let lastFailure: string | undefined;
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
      if (!following()) return;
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
    if (!followMachine.can(current.state, "failed")) return;
    if (current.state === "retrying" && current.timer !== undefined) return;
    const timer = setTimeout(() => {
      enter({ state: "retrying" });
      full();
    }, RETRY_FAILED_MS);
    enter({ state: "retrying", timer });
  };

  const wentAway = (why: SyncReport["status"], message: string): void => {
    if (!followMachine.can(current.state, "leftAlone")) return;
    const before = current.state === "away" ? current : undefined;
    const wait = before
      ? Math.min(before.wait * 2, AWAY_LONGEST_MS)
      : AWAY_FIRST_MS;
    if (before?.why !== why) io.out(message);
    enter({
      state: "away",
      why,
      wait,
      next: Date.now() + wait,
      askedOnReach: before?.askedOnReach ?? false,
    });
  };

  const handle = (report: SyncReport, whole: boolean): void => {
    // A request stopped by Ctrl+C is not the brain being away.
    if (stopping()) return;
    if (report.status === "no-drive") {
      wentAway(
        report.status,
        `${brain} does not show its drive for now. It is asked again shortly.`,
      );
      return;
    }
    if (report.status === "offline" || report.status === "unavailable") {
      wentAway(report.status, stopped(report, brain)?.message ?? "");
      return;
    }
    const failed = stopped(report, brain);
    if (failed) {
      end(failed);
      return;
    }
    if (followMachine.can(current.state, "answered")) {
      io.out(`${brain} answers again.`);
      enter({ state: "retrying" });
      // Saved while it was away: up now, unless this was everything compared.
      if (!whole) full();
    }
    if (whole && followMachine.can(current.state, "compared")) {
      enter({ state: "in-step" });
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

  /**
   * Run engine work after the work before it, and tell what came of it.
   * `whole` says it compares everything.
   */
  const run = (
    work: () => Promise<SyncReport | void>,
    whole: boolean = false,
  ): Promise<void> => {
    queue = queue.then(async () => {
      if (!following()) return;
      deps.io.events?.state("syncing");
      const before = standing();
      try {
        const report = await work();
        // A failure while it ran may be of something it had already compared.
        if (report) handle(report, whole && standing() === before);
      } catch (error) {
        if (stopping()) return;
        // One file that cannot be read, or a brain that answered with an
        // error: told once, and everything compared again in a minute.
        const message = getErrorMessage(error);
        if (message !== lastFailure) {
          io.out(`A sync failed (${message}). It is tried again in a minute.`);
        }
        lastFailure = message;
        retryLater();
      }
      if (following()) tellState();
    });
    return queue;
  };

  const full = (): void => {
    lastFull = Date.now();
    // Watching again, should the watcher have given up on the brain.
    follower.follow(key);
    void run(() => engine.sync(), true);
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
    // Comments are no files: an editor that shows them reads them again.
    onChanged: (types): void => {
      if (types.includes(COMMENT_TYPE)) deps.io.events?.commentsChanged();
    },
    syncTypes: (types): Promise<void> => run(() => engine.syncTypes(types)),
    // Changes may have been missed, of comments too.
    fullSync: (): void => {
      full();
      deps.io.events?.commentsChanged();
    },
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
    if (!following()) return;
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

  /** A change that could not be looked at: compared again in a minute. */
  const missed = (): void => {
    retryLater();
    if (following()) tellState();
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
          missed();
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
    if (current.state === "away") {
      // Away: asked again once the watcher reaches the brain, then more
      // slowly each time while it still cannot be synced with.
      const reached = watching === "watching" && !current.askedOnReach;
      if (reached || now >= current.next) {
        current.askedOnReach ||= reached;
        current.next = now + current.wait;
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
    settle(path).catch(missed);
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
  deps.signal?.removeEventListener("abort", stop);
  // The sync that is running finishes, or ends with its stopped request.
  await queue;
  asking = false;
  for (const line of held.splice(0)) deps.io.out(line);
  tellState();
  deps.io.out("Stopped.");
  const last = standing();
  return last.state === "stopped" ? last.result : { success: true };
}
