import { lstatSync } from "node:fs";
import type { FSWatcher } from "chokidar";
import chokidar from "chokidar";
import type { Logger } from "@brains/utils/logger";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import {
  Cause,
  Effect,
  Exit,
  FiberMap,
  Scope,
  withOptionalClock,
} from "@brains/utils/effect";
import type { Clock } from "@brains/utils/effect";
import { deferred } from "@brains/utils/deferred";
import { isErrnoException } from "@brains/utils/predicates";
import { linkOnPath } from "./content-links";
import { fileDigest } from "./fs-utils";
import { isImageFile } from "./image-file-utils";
import {
  DOCUMENT_SIDECAR_SUFFIX,
  isDocumentFile,
  isDocumentSidecarFile,
} from "./document-file-utils";
import { resolveInSyncPath, toSyncRelativePath } from "./path-utils";

/** How long a burst of changes waits for the next one. */
const BURST_DELAY_MS = 500;
/** How long a written file must stay as it is before its change is reported. */
const WRITE_SETTLED_MS = 2000;
/**
 * How long a burst that removed a file waits. A renamed file is reported gone
 * at once and present only when its write has settled; handled apart, the two
 * are a removal and a new file.
 */
export const REMOVAL_BURST_DELAY_MS: number = WRITE_SETTLED_MS + 1000;
/** How long an export's own write is remembered, to tell its echo by. */
const OWN_WRITE_RETENTION_MS = 10_000;
/**
 * How long a pull's paths stay ignored. A polling watcher reports a large
 * pull minutes late; matching HEAD, not the clock, decides what is ignored,
 * so this only bounds the bookkeeping.
 */
const PULLED_PATH_RETENTION_MS = 30 * 60_000;

/** The given paths, relative to the sync path, that match HEAD. */
export type MatchesHead = (paths: string[]) => Promise<string[]>;

function documentPath(path: string): string {
  return isDocumentSidecarFile(path)
    ? path.slice(0, -DOCUMENT_SIDECAR_SUFFIX.length)
    : path;
}

/**
 * Determine whether a file change should be processed by directory sync.
 * Rejects files in underscore-prefixed directories (e.g., _obsidian/)
 * and binary files outside their entity directories.
 */
export function shouldProcessPath(path: string, syncPath: string): boolean {
  const relativePath = toSyncRelativePath(syncPath, path);
  const firstSegment = relativePath.split("/")[0];
  if (firstSegment?.startsWith("_")) return false;
  if (path.endsWith(".md")) return true;
  // A YAML type's file; the import leaves one under any other folder alone.
  if (
    path.endsWith(".yaml") &&
    firstSegment !== undefined &&
    relativePath.includes("/")
  )
    return true;
  if (relativePath.startsWith("document/"))
    return isDocumentFile(documentPath(relativePath));
  return relativePath.startsWith("image/") && isImageFile(path);
}

/** Whether a path is a symbolic link now; false where nothing is. */
function isLinkNow(path: string): boolean {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

/**
 * Whether chokidar should skip a path: dotfiles and dot-directories inside the
 * sync path (`.git`, `.obsidian`). Chokidar matches the absolute path, so only
 * the segments below the sync root count; a dot-directory above it (a brain
 * under `~/.local/share`) must not hide the whole tree.
 */
export function isIgnoredWatchPath(path: string, syncPath: string): boolean {
  return toSyncRelativePath(syncPath, path)
    .split("/")
    .some((segment) => segment.startsWith("."));
}

export interface FileWatcherOptions {
  syncPath: string;
  watchInterval: number;
  logger: Logger;
  onFileChange?: ((event: string, path: string) => Promise<void>) | undefined;
  onFileChanges?:
    ((changes: ReadonlyMap<string, string>) => Promise<void>) | undefined;
  clock?: Clock.Clock | undefined;
}

/**
 * A watcher runs once: it can be started again only while it never got going,
 * and a stopped one stays stopped. Batches of changes are processed beside
 * this, several at a time.
 */
export const fileWatcherMachine: StateMachine<
  WatcherState["state"],
  "start" | "ready" | "startFailed" | "stop"
> = defineStateMachine({
  name: "file watcher",
  initial: ["idle"],
  states: ["idle", "starting", "watching", "stopped"],
  steps: {
    start: { from: ["idle"], to: "starting" },
    ready: { from: ["starting"], to: "watching" },
    startFailed: { from: ["starting"], to: "idle" },
    stop: { from: ["idle", "starting", "watching"], to: "stopped" },
  },
});

type WatcherState =
  | { state: "idle" }
  | { state: "starting" | "watching"; watcher: FSWatcher }
  /** Stopping, or done with it: `done` says when. */
  | { state: "stopped"; done: Promise<void> };

/**
 * Handles file watching functionality for directory sync
 */
export class FileWatcher {
  private current: WatcherState = { state: "idle" };
  private watchCallback?: ((event: string, path: string) => void) | undefined;
  private pendingChanges = new Map<string, string>();
  private ownWrites = new Map<
    string,
    { digest: string | null; expiresAt: number }
  >();
  private pulledPaths = new Map<string, number>();
  /** The symbolic links told of, so that one's removal is no file's. */
  private readonly links = new Set<string>();
  private matchesHead: MatchesHead | undefined;
  private readonly delayScope: Scope.Closeable;
  private readonly delayedBatches: FiberMap.FiberMap<string, void, never>;
  private readonly clock: Clock.Clock | undefined;
  private readonly activeCallbacks = new Set<Promise<void>>();
  private readonly syncPath: string;
  private readonly watchInterval: number;
  private readonly logger: Logger;
  private readonly onFileChange?:
    ((event: string, path: string) => Promise<void>) | undefined;
  private readonly onFileChanges?:
    ((changes: ReadonlyMap<string, string>) => Promise<void>) | undefined;

  constructor(options: FileWatcherOptions) {
    this.syncPath = options.syncPath;
    this.watchInterval = options.watchInterval;
    this.logger = options.logger;
    this.onFileChange = options.onFileChange;
    this.onFileChanges = options.onFileChanges;
    this.clock = options.clock;
    this.delayScope = Effect.runSync(Scope.make());
    this.delayedBatches = Effect.runSync(
      Scope.provide(FiberMap.make<string, void, never>(), this.delayScope),
    );
  }

  async start(): Promise<void> {
    if (this.isWatching()) {
      this.logger.debug("Already watching directory");
      return;
    }
    if (!fileWatcherMachine.can(this.current.state, "start")) {
      throw new Error("Cannot restart a stopped file watcher");
    }

    this.logger.debug("Starting directory watch", {
      path: this.syncPath,
      interval: this.watchInterval,
    });

    const watcher = chokidar.watch(this.syncPath, {
      ignored: (path: string): boolean =>
        isIgnoredWatchPath(path, this.syncPath),
      // A link is told of as itself; what it leads to is not the folder's.
      followSymlinks: false,
      ignoreInitial: true,
      persistent: true,
      interval: this.watchInterval,
      awaitWriteFinish: {
        stabilityThreshold: WRITE_SETTLED_MS,
        pollInterval: 100,
      },
    });
    this.current = { state: "starting", watcher };

    watcher
      .on("add", (path) => void this.handleFileChange("add", path))
      .on("change", (path) => void this.handleFileChange("change", path))
      .on("unlink", (path) => void this.handleFileChange("delete", path))
      .on("error", (error) => this.logger.error("Watcher error", error));

    if (this.watchCallback) {
      watcher.on("all", this.watchCallback);
    }

    try {
      await this.awaitReady(watcher);
      // It may have been stopped meanwhile, and stays so.
      if (fileWatcherMachine.can(this.current.state, "ready"))
        this.current = { state: "watching", watcher };
    } catch (error) {
      if (fileWatcherMachine.can(this.current.state, "startFailed"))
        this.current = { state: "idle" };
      try {
        await watcher.close();
      } catch {
        // Preserve the watcher startup error.
      }
      throw error;
    }
  }

  stop(): Promise<void> {
    if (this.current.state === "stopped") return this.current.done;
    const watcher =
      this.current.state === "idle" ? undefined : this.current.watcher;
    const stopped = deferred();
    this.current = { state: "stopped", done: stopped.promise };
    this.stopWatcher(watcher).then(stopped.resolve, stopped.reject);
    return stopped.promise;
  }

  private async stopWatcher(watcher: FSWatcher | undefined): Promise<void> {
    const closeDelay = this.closeDelayScope();
    this.pendingChanges.clear();
    this.ownWrites.clear();
    this.pulledPaths.clear();

    const cleanup = [
      closeDelay,
      ...(watcher ? [watcher.close()] : []),
      ...this.activeCallbacks,
    ];
    const results = await Promise.allSettled(cleanup);
    const failure = results.find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    if (watcher) this.logger.info("Stopped directory watch");
    if (failure) throw failure.reason;
  }

  private awaitReady(watcher: FSWatcher): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const onReady = (): void => {
        watcher.off("error", onStartupError);
        resolve();
      };
      const onStartupError = (error: unknown): void => {
        watcher.off("ready", onReady);
        reject(error);
      };
      watcher.once("ready", onReady);
      watcher.once("error", onStartupError);
    });
  }

  setCallback(callback: (event: string, path: string) => void): void {
    this.watchCallback = callback;

    if ("watcher" in this.current) this.current.watcher.on("all", callback);
  }

  /**
   * Ignore the echo of a file an export wrote or removed. The echo is told
   * by content, not by time or by count: a change to the path is dropped
   * only while the file still holds the bytes the export left (or is still
   * gone, after a removal). Anything else there is someone's edit, made
   * since or saved over the export, and is delivered.
   */
  ignoreOwnWrite(path: string, digest: string | null): void {
    this.ownWrites.set(toSyncRelativePath(this.syncPath, path), {
      digest,
      expiresAt: Date.now() + OWN_WRITE_RETENTION_MS,
    });
  }

  /** Drop the changes that are an export's own, as the files are now. */
  private async withoutOwnEchoes(
    changes: Map<string, string>,
  ): Promise<Map<string, string>> {
    const now = Date.now();
    for (const [path, { expiresAt }] of this.ownWrites) {
      if (expiresAt <= now) this.ownWrites.delete(path);
    }
    const echoes = await Promise.all(
      [...changes.keys()].map(async (path) => {
        const written = this.ownWrites.get(path);
        if (!written) return [];
        if ((await this.digestNow(path)) === written.digest) return [path];
        // The file moved on from what the export left: that write is past.
        this.ownWrites.delete(path);
        return [];
      }),
    );
    const dropped = new Set(echoes.flat());
    if (dropped.size === 0) return changes;
    this.logger.debug("Suppressed the echoes of exported files", {
      paths: [...dropped],
    });
    return new Map([...changes].filter(([path]) => !dropped.has(path)));
  }

  /**
   * The digest of a file's bytes now, or null when there is no file. A file
   * that cannot be read matches nothing, so its change is delivered.
   */
  private async digestNow(path: string): Promise<string | null | undefined> {
    if (await linkOnPath(this.syncPath, path)) return undefined;
    try {
      return await fileDigest(resolveInSyncPath(this.syncPath, path));
    } catch (error) {
      if (isErrnoException(error) && error.code === "ENOENT") return null;
      // Delivering an echo costs a redundant job; dropping an edit loses it.
      this.logger.warn("Could not read a changed file to tell its echo", {
        path,
        error,
      });
      return undefined;
    }
  }

  /**
   * Ignore what a pull wrote or removed. Git reconciliation imports a pull's
   * changes from the commits themselves, so the watcher seeing the same files
   * is an echo for as long as each path still matches HEAD; an edit made since
   * differs from HEAD and is delivered. Every event for a path is checked,
   * however many and however late.
   */
  ignorePulledPaths(paths: string[], matchesHead: MatchesHead): void {
    const expiresAt = Date.now() + PULLED_PATH_RETENTION_MS;
    for (const path of paths) {
      this.pulledPaths.set(toSyncRelativePath(this.syncPath, path), expiresAt);
    }
    this.matchesHead = matchesHead;
  }

  /** Drop the changes that are a pull's own, as HEAD shows them now. */
  private async withoutPulledEchoes(
    changes: Map<string, string>,
  ): Promise<Map<string, string>> {
    const now = Date.now();
    for (const [path, expiresAt] of this.pulledPaths) {
      if (expiresAt <= now) this.pulledPaths.delete(path);
    }
    const candidates = [...changes.keys()].filter((path) =>
      this.pulledPaths.has(path),
    );
    if (candidates.length === 0 || !this.matchesHead) return changes;
    try {
      const echoes = new Set(await this.matchesHead(candidates));
      return new Map([...changes].filter(([path]) => !echoes.has(path)));
    } catch (error) {
      // Delivering an echo costs a redundant job; dropping an edit loses it.
      this.logger.warn("Could not compare pulled paths with HEAD", { error });
      return changes;
    }
  }

  /**
   * Whether a change is a symbolic link's: one added, which the import
   * refuses by name whatever it is called, or one removed.
   */
  private isLinkChange(event: string, relativePath: string): boolean {
    if (event === "delete") return this.links.delete(relativePath);
    const isLink = isLinkNow(resolveInSyncPath(this.syncPath, relativePath));
    if (isLink) this.links.add(relativePath);
    else this.links.delete(relativePath);
    return isLink;
  }

  private async handleFileChange(event: string, path: string): Promise<void> {
    if (this.current.state === "stopped") return;
    const relativePath = toSyncRelativePath(this.syncPath, path);
    const passed = this.isLinkChange(event, relativePath)
      ? // No file was behind a link that is gone, so no entry goes with it.
        event === "delete" || relativePath.startsWith("_")
      : !shouldProcessPath(path, this.syncPath);
    if (passed) return;

    this.logger.debug("File change detected", { event, path });
    this.pendingChanges.set(relativePath, event);

    const removes = [...this.pendingChanges.values()].includes("delete");
    const delayedBatch = Effect.sleep(
      removes ? REMOVAL_BURST_DELAY_MS : BURST_DELAY_MS,
    ).pipe(Effect.andThen(Effect.sync(() => this.startPendingProcessing())));
    const ownedDelay = withOptionalClock(delayedBatch, this.clock);
    FiberMap.setUnsafe(
      this.delayedBatches,
      "file-change-batch",
      Effect.runFork(ownedDelay),
    );
  }

  private async processPendingChanges(): Promise<void> {
    if (this.pendingChanges.size === 0) {
      return;
    }

    const pending = new Map(this.pendingChanges);
    this.pendingChanges.clear();
    const changes = await this.withoutPulledEchoes(
      await this.withoutOwnEchoes(pending),
    );
    // Compare echoes at their actual paths first. Then import an edited
    // sidecar through its file, once. Only removing the file deletes a record.
    for (const [path, event] of changes) {
      if (!isDocumentSidecarFile(path)) continue;
      changes.delete(path);
      const file = documentPath(path);
      if (event !== "delete" && !changes.has(file)) changes.set(file, "change");
    }
    if (changes.size === 0) return;

    this.logger.debug("Processing batched file changes", {
      changeCount: changes.size,
    });

    if (this.onFileChanges) {
      const fullChanges = new Map(
        [...changes].map(([path, event]) => [
          resolveInSyncPath(this.syncPath, path),
          event,
        ]),
      );
      try {
        await this.onFileChanges(fullChanges);
      } catch (error) {
        this.logger.error("Error processing file change batch", { error });
      }
      return;
    }

    for (const [path, event] of changes) {
      const fullPath = resolveInSyncPath(this.syncPath, path);

      try {
        if (this.onFileChange) {
          await this.onFileChange(event, fullPath);
        }
      } catch (error) {
        this.logger.error("Error processing file change", {
          path,
          event,
          error,
        });
      }
    }
  }

  private startPendingProcessing(): void {
    if (this.current.state === "stopped") return;

    const callback = this.processPendingChanges();
    this.activeCallbacks.add(callback);
    void callback.then(
      () => this.activeCallbacks.delete(callback),
      () => this.activeCallbacks.delete(callback),
    );
  }

  private async closeDelayScope(): Promise<void> {
    const result = await Effect.runPromiseExit(
      Scope.close(this.delayScope, Exit.void),
    );
    if (Exit.isFailure(result)) throw Cause.squash(result.cause);
  }

  isWatching(): boolean {
    return "watcher" in this.current;
  }

  getPendingChangesCount(): number {
    return this.pendingChanges.size;
  }
}
