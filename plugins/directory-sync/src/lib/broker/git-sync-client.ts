import type {
  GitConnectRefusal,
  GitLogEntry,
  GitReconciliationCheckpoint,
  GitReconciliationDelta,
  GitSyncStatus,
  HistoryPurgeRequest,
  HistoryPurgeResult,
  PullResult,
} from "../../types";
import { BrokerUnavailableError } from "./errors";
import type { BrokerConnection } from "./client";
import type { StatusMessage } from "./protocol";
import { isMutatingOperation } from "./operations";
import type { GitOperation, GitOperationResult } from "./operations";

/**
 * `IGitSync` over the broker.
 *
 * Callers keep the seam they already had; what changes is that every method is
 * one owned operation rather than a sequence they run themselves. That is the
 * whole point — `commit` here is atomic against another process's `commit`,
 * which the in-process implementation could not offer at any lock granularity
 * it had available.
 *
 * `withLock` is deliberately not implemented. It was a lease held across work
 * the broker cannot see, and the two callers that used it composed *multiple*
 * operations under it, so it never made a single operation atomic anyway.
 * Its sequencing moves into operations whose typed results carry what the
 * caller needs.
 *
 * The owner can be replaced underneath a running role — that is the point of a
 * proven-safe replacement, which leaves web and worker up — so this reattaches
 * rather than staying broken. What it will not do is decide that an
 * interrupted mutation never happened; see `#run`.
 */

export interface BrokerGitSyncOptions {
  /** Opens a connection to whichever broker currently owns the socket. */
  connect: () => Promise<BrokerConnection>;
  checkoutPath: string;
  branch: string;
  remoteFingerprint: string;
  /** Client-side configuration; reading it needs no Git. */
  remoteUrl: string;
  /** Whether Studio connected a repository, where brain.yaml names none. */
  ownerConnected?: (() => boolean) | undefined;
  /** After each pull, whether it worked or not. */
  onPulled?: (() => Promise<void>) | undefined;
  /**
   * Called when this checkout is registered with a *different* broker than
   * before. Whatever the old owner was in the middle of is ambiguous now, and
   * only the repository can settle it — so the caller reconciles rather than
   * assuming its last mutation did or did not land.
   */
  onOwnerReplaced?: ((brokerId: string) => void) | undefined;
  /** Schedules reattachment/reconciliation without waiting for another call. */
  onOwnerUnavailable?: (() => void) | undefined;
}

export class BrokerGitSync {
  readonly #options: BrokerGitSyncOptions;
  #connection: BrokerConnection | null = null;
  /** The connection being opened, shared by every call that needs one. */
  #linking: Promise<BrokerConnection> | null = null;
  #ownerId: string | null = null;
  #closed = false;

  constructor(options: BrokerGitSyncOptions) {
    this.#options = options;
  }

  /** Attach to the current owner, registering this checkout with it. */
  async attach(): Promise<void> {
    await this.#link();
  }

  async #link(): Promise<BrokerConnection> {
    this.#assertOpen();
    if (this.#connection) return this.#connection;
    this.#linking ??= this.#open().finally(() => {
      this.#linking = null;
    });
    return this.#linking;
  }

  #assertOpen(): void {
    if (!this.#closed) return;
    // Reattaching is for an owner that was replaced, not for a client that
    // shut itself down. Reconnecting here would resurrect a role mid-exit.
    throw new BrokerUnavailableError(
      this.#options.checkoutPath,
      "this client has been cleaned up",
    );
  }

  async #open(): Promise<BrokerConnection> {
    const connection = await this.#options.connect();
    let status: StatusMessage;
    try {
      // Registration is where identity is checked, so a replacement owning a
      // different repository is refused here rather than silently adopted.
      status = await connection.registerCheckout({
        checkoutPath: this.#options.checkoutPath,
        branch: this.#options.branch,
        remoteFingerprint: this.#options.remoteFingerprint,
      });
      this.#assertOpen();
    } catch (error) {
      connection.close();
      throw error;
    }
    this.#connection = connection;
    connection.onUnavailable(() => {
      if (this.#connection !== connection || this.#closed) return;
      this.#connection = null;
      this.#options.onOwnerUnavailable?.();
    });

    // The broker announces its own identity, so a replacement is a fact rather
    // than an inference from a dropped socket: reconnecting to the same owner
    // after a blip is not a replacement.
    const previousOwner = this.#ownerId;
    this.#ownerId = status.brokerId;
    if (previousOwner !== null && previousOwner !== status.brokerId) {
      this.#options.onOwnerReplaced?.(status.brokerId);
    }
    return connection;
  }

  /**
   * Run one operation, surviving a replaced owner without inventing history.
   *
   * A read is replayable: nothing it observed can have changed because this
   * process lost a socket. A mutation is not. If its acknowledgement is lost
   * to a replaced broker, whether it landed is unknowable from here, and
   * re-running it from intent is how one commit becomes two. That is reported
   * to the caller instead — reconciliation from repository state is what
   * resolves it, never a retry.
   */
  async #run<TOperation extends GitOperation>(
    operation: TOperation,
    runOptions: {
      onProgress?: (() => void) | undefined;
      signal?: AbortSignal | undefined;
    } = {},
  ): Promise<GitOperationResult<TOperation["name"]>> {
    const connection = await this.#link();
    try {
      return await connection.execute(
        this.#options.checkoutPath,
        operation,
        runOptions,
      );
    } catch (error) {
      if (!(error instanceof BrokerUnavailableError)) throw error;
      // Another call may have reattached since: that connection stays.
      if (this.#connection === connection) this.#connection = null;
      if (isMutatingOperation(operation)) throw error;

      const replacement = await this.#link();
      return replacement.execute(
        this.#options.checkoutPath,
        operation,
        runOptions,
      );
    }
  }

  /** Whether the owner is currently willing to change the checkout. */
  async admitsMutations(): Promise<boolean> {
    const connection = await this.#link();
    return (await connection.status()).admitsMutations;
  }

  /**
   * Reconcile what the owner has no whole record of, and have it admit
   * changes again; nothing while it does already.
   *
   * The broker cannot know when that is done: the queue and the durable
   * checkpoint live here, not there. It refuses when it lost track of
   * something more meanwhile, which `replay` may have been too early for, and
   * so does an owner that was replaced meanwhile.
   */
  async reopenAdmission(replay: () => Promise<unknown>): Promise<void> {
    const connection = await this.#link();
    const { admitsMutations, doubts } = await connection.status();
    if (admitsMutations) return;
    await replay();
    await connection.openAdmission(doubts);
  }

  hasRemote(): boolean {
    return (
      this.#options.remoteUrl.length > 0 ||
      this.#options.ownerConnected?.() === true
    );
  }

  initialize(): Promise<GitConnectRefusal | undefined> {
    return this.#run({ name: "initialize" });
  }

  getStatus(): Promise<GitSyncStatus> {
    return this.#run({ name: "get-status" });
  }

  hasLocalChanges(): Promise<boolean> {
    return this.#run({ name: "has-local-changes" });
  }

  commit(message?: string): Promise<void> {
    return this.#run({
      name: "commit",
      ...(message === undefined ? {} : { message }),
    });
  }

  push(signal?: AbortSignal): Promise<void> {
    return this.#run({ name: "push" }, { ...(signal ? { signal } : {}) });
  }

  commitAndPush(): Promise<{
    pushed: boolean;
    checkpoint: GitReconciliationCheckpoint | null;
  }> {
    return this.#run({ name: "commit-and-push" });
  }

  async pull(
    signal?: AbortSignal,
    onProgress?: () => void,
  ): Promise<PullResult> {
    // Progress still reaches the caller, so operation-status freshness is
    // preserved; a healthy slow pull must not read as stalled.
    try {
      return await this.#run(
        { name: "pull" },
        {
          ...(onProgress ? { onProgress } : {}),
          ...(signal ? { signal } : {}),
        },
      );
    } finally {
      await this.#options.onPulled?.();
    }
  }

  async acknowledgePullConflicts(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.#run({ name: "acknowledge-pull-conflicts", ids });
  }

  getReconciliationDelta(
    checkpoint?: GitReconciliationCheckpoint,
  ): Promise<GitReconciliationDelta> {
    return this.#run({
      name: "get-reconciliation-delta",
      ...(checkpoint === undefined ? {} : { checkpoint }),
    });
  }

  purgeDeletedHistory(
    request: HistoryPurgeRequest,
  ): Promise<HistoryPurgeResult> {
    return this.#run({
      name: "purge-deleted-history",
      directories: request.directories,
      deletedBefore: request.deletedBefore,
      ...(request.checkpoint === undefined
        ? {}
        : { checkpoint: request.checkpoint }),
    });
  }

  getCheckpoint(): Promise<GitReconciliationCheckpoint> {
    return this.#run({ name: "get-checkpoint" });
  }

  log(filePath: string, limit?: number): Promise<GitLogEntry[]> {
    return this.#run({
      name: "log-file",
      filePath,
      ...(limit === undefined ? {} : { limit }),
    });
  }

  show(sha: string, filePath: string): Promise<string> {
    return this.#run({ name: "show-file", sha, filePath });
  }

  async cleanup(): Promise<void> {
    // Client lifecycle only. The broker owns any operation still running and
    // carries it to a terminal result whether this client watches or not.
    this.#closed = true;
    this.#connection?.close();
    this.#connection = null;
  }
}
