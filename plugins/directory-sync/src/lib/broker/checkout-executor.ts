import type { SimpleGit } from "simple-git";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { SerialQueue } from "@brains/utils/serial-queue";
import { commitGitChanges, pushGitChanges } from "./git-commit";
import { getFileHistory, showFileAtCommit } from "./git-history";
import { PACK_EVERY_MS, packHistory } from "./git-pack";
import { initializeGitRepository } from "./git-init";
import type { GitNetwork } from "./git-stall";
import {
  transferFailure,
  type OwnerRemote,
  type RepositoryInUse,
} from "./owner-remote";
import { moveRepository, type RepositoryMove } from "./owner-move";
import { aheadOf, syncOwnerRepository } from "./owner-pull";
import { sanitizeMessage } from "../sync-issues";
import { checkoutTarget } from "../owner-git-policy";
import { commitWithoutPull, pullGitChanges } from "./git-pull";
import { purgeDeletedHistory } from "./git-purge";
import { acknowledgePullConflicts } from "./pull-conflict-spool";
import {
  getCurrentReconciliationCheckpoint,
  getReconciliationDelta,
} from "./git-reconciliation-state";
import type { ReconciliationIdentity } from "./git-reconciliation-state";
import { getGitStatus, hasGitLocalChanges } from "./git-status";
import { buildGitCredentialEnv } from "./git-credentials";
import { managedGit } from "./managed-git";
import { settingsNotUsed } from "./computer-settings";
import { isMutatingOperation, parseGitOperationResult } from "./operations";
import type { GitOperation, GitOperationResult } from "./operations";
import type {
  GitReconciliationCheckpoint,
  GitSyncStatus,
  NotSyncing,
  PullResult,
} from "../../types";
import type { WhenBothHaveContent } from "../../types/config";

/**
 * Runs semantic Git operations for exactly one checkout.
 *
 * This is where ownership actually lives. Every operation takes one turn of a
 * serial queue and holds it for the complete sequence, so a second caller
 * cannot run between another caller's `add -A` and its `commit` — the
 * interleaving reproduced in `test/git/operation-atomicity.test.ts`, where one
 * owner's commit captured the other owner's file.
 *
 * `simple-git` is constructed by `managedGit` and nowhere else. It is a Git adapter, not
 * an ownership or recovery boundary: if Bun loses a child completion, its
 * Promise simply never settles, the queue turn stays held, and the operation
 * stays owned rather than being retried or unlocked. Detecting and recovering
 * from that is supervision's job, not this class's.
 */

export interface CheckoutExecutorOptions {
  logger: Logger;
  dataDir: string;
  branch: string;
  remoteUrl: string;
  /**
   * Turned into environment-supplied Git config for each network child, so it
   * never reaches `.git/config` or argv. See `git-credentials.ts`.
   */
  authToken?: string | undefined;
  /**
   * What the owner connected in Studio, asked by every operation: it counts
   * instead of the remote above, or that one does until the brain has moved.
   */
  repositoryInUse?: (() => Promise<RepositoryInUse>) | undefined;
  remoteFingerprint: string;
  timeoutMs: number;
  authorName?: string | undefined;
  authorEmail?: string | undefined;
  /** See `git.whenBothHaveContent`; refuses when absent. */
  whenBothHaveContent?: WhenBothHaveContent | undefined;
  /**
   * Runs inside the turn once the operation itself has returned. In-process
   * tests hold it to keep a turn owned after its work has landed.
   */
  afterOperation?: ((operation: GitOperation) => Promise<void>) | undefined;
  /** How often the history may be packed, counted from the start. */
  packEveryMs?: number | undefined;
}

export interface OperationRunOptions {
  signal?: AbortSignal | undefined;
  onProgress?: (() => void) | undefined;
  /**
   * Called once the operation holds the checkout turn.
   *
   * Waiting in the queue is not stalling, so nothing may judge this
   * request's progress until it has actually started.
   */
  onStart?: (() => void) | undefined;
}

export class CheckoutOperationExecutor {
  readonly #queue = new SerialQueue();
  readonly #options: CheckoutExecutorOptions;
  #git: SimpleGit | null = null;
  /** A start has enough to do, so it counts as the last packing. */
  #packedAt = Date.now();
  /** What the computer sets for this repository and sync leaves alone. */
  #settingsNotUsed: string[] = [];
  /** Why the last sync with a repository connected in Studio failed. */
  #ownerFailure: { remoteUrl: string; reason: string } | undefined;
  /** Why the last sync's own commits did not reach the one in brain.yaml. */
  #pushFailure: string | undefined;
  /** Why the last try to move to another repository failed. */
  #moveFailure: { remoteUrl: string; reason: string } | undefined;

  constructor(options: CheckoutExecutorOptions) {
    this.#options = options;
  }

  /**
   * One turn per operation. The turn covers the whole sequence, which is the
   * property command-level exclusion cannot provide.
   */
  execute<TOperation extends GitOperation>(
    operation: TOperation,
    runOptions: OperationRunOptions = {},
  ): Promise<GitOperationResult<TOperation["name"]>> {
    // Checked on the way out as well as on the way in: the contract is what
    // makes the result typed, and a broker bug should surface here rather than
    // as a well-formed lie to whoever asked.
    return this.#queue.run(async () => {
      runOptions.onStart?.();
      const inUse = (await this.#options.repositoryInUse?.()) ?? {};
      // Also when it failed: that may be for want of one of them.
      const value = await this.#dispatch(operation, runOptions, inUse).finally(
        () => this.#noteSettings(operation, inUse),
      );
      // After the adapter returned, still inside the turn: holding here keeps
      // the turn owned by an operation that has already changed the checkout.
      await this.#options.afterOperation?.(operation);
      const result = parseGitOperationResult<TOperation["name"]>(
        operation.name,
        value,
      );
      if (isMutatingOperation(operation)) this.#packWhenDue();
      return result;
    }, runOptions.signal);
  }

  /** In a turn of its own, so whoever asked for the operation has its answer. */
  #packWhenDue(): void {
    const { dataDir, logger, packEveryMs = PACK_EVERY_MS } = this.#options;
    if (Date.now() - this.#packedAt < packEveryMs) return;
    this.#packedAt = Date.now();
    void this.#queue
      .run(() => packHistory(dataDir))
      .then(
        (packed) => packed && logger.info("Packed the Git history"),
        (error: unknown) =>
          logger.warn("Packing the Git history failed; it is tried again", {
            error,
          }),
      );
  }

  get #client(): SimpleGit {
    // Local operations are managed too: a `pre-commit` hook runs inside
    // the checkout turn just as surely as a network one does.
    this.#git ??= managedGit(this.#options.dataDir);
    return this.#git;
  }

  get #credentialEnv(): Record<string, string> {
    return buildGitCredentialEnv(
      this.#options.remoteUrl,
      this.#options.authToken,
    );
  }

  /**
   * Network settings for one operation, including its progress signal.
   *
   * Only `pull` used to carry it, so a clone or a push that ran long looked
   * stalled to the role waiting on it while transferring perfectly well.
   */
  #netFor(runOptions: OperationRunOptions, owner?: OwnerRemote): GitNetwork {
    // The one way to the network, so local history can never take it.
    if (owner ? !owner.open : !this.#options.remoteUrl) {
      throw new Error("This Brain has no remote to sync its content with");
    }
    return {
      baseDir: this.#options.dataDir,
      timeoutMs: this.#options.timeoutMs,
      credentialEnv: this.#credentialEnv,
      authorize: owner?.open?.authorize,
      ...(runOptions.onProgress ? { onProgress: runOptions.onProgress } : {}),
    };
  }

  async #dispatch(
    operation: GitOperation,
    runOptions: OperationRunOptions,
    inUse: RepositoryInUse,
  ): Promise<GitOperationResult> {
    const { logger, dataDir } = this.#options;
    const { owner, move } = inUse;
    const { branch, remoteUrl, remoteFingerprint } = owner ?? this.#options;
    const identity: ReconciliationIdentity = { branch, remoteFingerprint };
    // Whether the brain's commits go to a repository now. One connected in
    // Studio gets its first ones from a sync, which knows how to start it.
    const pushes = owner ? owner.open?.reached === true : remoteUrl.length > 0;

    switch (operation.name) {
      case "initialize": {
        const prepared = await initializeGitRepository({
          logger,
          dataDir,
          // What Studio connects is attached by a sync, never by a start.
          remoteUrl: owner ? "" : this.#options.remoteUrl,
          credentialEnv: this.#credentialEnv,
          attached: owner !== undefined && (await belongsToOwner(dataDir)),
          branch,
          timeoutMs: this.#options.timeoutMs,
          ...(runOptions.onProgress
            ? { onProgress: runOptions.onProgress }
            : {}),
          ...(runOptions.signal ? { signal: runOptions.signal } : {}),
          ...(this.#options.authorName
            ? { authorName: this.#options.authorName }
            : {}),
          ...(this.#options.authorEmail
            ? { authorEmail: this.#options.authorEmail }
            : {}),
          ...(this.#options.whenBothHaveContent
            ? { whenBothHaveContent: this.#options.whenBothHaveContent }
            : {}),
        });
        if ("refused" in prepared) return prepared;
        this.#git = prepared.git;
        return undefined;
      }

      case "get-status": {
        const status = await getGitStatus(
          this.#client,
          logger,
          branch,
          remoteUrl,
          dataDir,
        );
        return {
          ...(owner
            ? this.#ownerStatus(status, owner)
            : this.#deployedStatus(status)),
          ...(this.#settingsNotUsed.length > 0 && {
            settingsNotUsed: this.#settingsNotUsed,
          }),
          ...(move && { moving: this.#moveStatus(move) }),
        };
      }

      case "has-local-changes":
        return hasGitLocalChanges(this.#client);

      case "commit":
        return commitGitChanges(this.#client, logger, operation.message);

      case "push":
        return this.#push(
          branch,
          this.#netFor(runOptions, owner),
          runOptions.signal,
        );

      case "commit-and-push": {
        // One turn covers status, commit, push, and the checkpoint derived
        // from the resulting HEAD, so nothing can move HEAD between the push
        // and the capture that advances past it.
        const status = await getGitStatus(
          this.#client,
          logger,
          branch,
          remoteUrl,
          dataDir,
        );
        if (!status.isRepo) {
          throw new Error("Git repository is unavailable");
        }
        if (!status.hasChanges && status.ahead === 0) {
          // A prior attempt may have pushed successfully and crashed before
          // acknowledging its durable caller. Return the currently confirmed
          // local/remote checkpoint so that attempt can settle safely.
          return {
            pushed: false,
            checkpoint: await getConfirmedReconciliationCheckpoint(
              this.#client,
              identity,
              pushes,
            ),
          };
        }
        if (status.hasChanges) {
          await commitGitChanges(this.#client, logger);
        }
        const push = (): Promise<void> =>
          this.#push(
            branch,
            this.#netFor(runOptions, owner),
            runOptions.signal,
          );
        const pushed =
          pushes &&
          (owner
            ? await this.#transferred(owner, push)
            : await push().then(() => true));
        return {
          pushed,
          checkpoint: await getConfirmedReconciliationCheckpoint(
            this.#client,
            identity,
            pushed,
          ),
        };
      }

      case "pull":
        return this.#moving(inUse, branch, runOptions, () => {
          if (owner) return this.#syncOwner(owner, runOptions);
          if (!remoteUrl)
            return commitWithoutPull(this.#client, logger, dataDir);
          return this.#syncDeployed(branch, runOptions);
        });

      case "purge-deleted-history":
        // A repository that can't be reached now still holds the files, and
        // would bring them back: they go once it can be reached.
        if (remoteUrl && !pushes) {
          return {
            purged: [],
            checkpoint: operation.checkpoint ?? null,
            skipped: "remote-not-merged",
          };
        }
        return purgeDeletedHistory(dataDir, {
          logger,
          branch,
          net: pushes ? this.#netFor(runOptions, owner) : undefined,
          directories: operation.directories,
          deletedBefore: operation.deletedBefore,
          checkpoint: operation.checkpoint,
          signal: runOptions.signal,
        });

      case "acknowledge-pull-conflicts":
        await acknowledgePullConflicts(dataDir, operation.ids);
        return undefined;

      case "get-reconciliation-delta":
        return getReconciliationDelta(
          this.#client,
          identity,
          dataDir,
          operation.checkpoint,
        );

      case "get-checkpoint":
        return getCurrentReconciliationCheckpoint(this.#client, identity);

      case "log-file":
        return getFileHistory(
          this.#client,
          operation.filePath,
          operation.limit,
        );

      case "show-file":
        return showFileAtCommit(
          this.#client,
          operation.sha,
          operation.filePath,
        );
    }
  }

  /** Look again after each start and sync: a setting may have been moved. */
  async #noteSettings(
    { name: operation }: GitOperation,
    { owner }: RepositoryInUse,
  ): Promise<void> {
    if (operation !== "initialize" && operation !== "pull") return;
    const { logger, dataDir } = this.#options;
    const { remoteUrl } = owner ?? this.#options;
    const names = await settingsNotUsed(dataDir, remoteUrl).catch(
      (error: unknown) => {
        logger.debug("The computer's Git settings could not be read", {
          error,
        });
        return [];
      },
    );
    if (names.some((name) => !this.#settingsNotUsed.includes(name))) {
      logger.warn(
        "Sync does not use these Git settings of this computer. Set what the repository needs in the content folder's own Git configuration.",
        { settings: names },
      );
    }
    this.#settingsNotUsed = names;
  }

  /** Sync with the repository in brain.yaml. */
  async #syncDeployed(
    branch: string,
    runOptions: OperationRunOptions,
  ): Promise<PullResult> {
    const { logger } = this.#options;
    const net = this.#netFor(runOptions);
    const pulled = await pullGitChanges(
      this.#client,
      logger,
      branch,
      net,
      runOptions.signal,
      this.#options.whenBothHaveContent,
    );
    // A merge and a file somebody put in the folder are commits no export
    // follows. What the pull brought is taken in whether they land or not.
    if (await aheadOf(this.#client, branch)) {
      try {
        await this.#push(branch, net, runOptions.signal);
      } catch (error) {
        if (runOptions.signal?.aborted) throw error;
        logger.warn("Pulled, but what is new here was not pushed", { error });
        this.#pushFailure = getErrorMessage(error);
      }
    }
    return pulled;
  }

  async #push(
    branch: string,
    net: GitNetwork,
    signal: AbortSignal | undefined,
  ): Promise<void> {
    await pushGitChanges(this.#options.logger, branch, net, signal);
    this.#pushFailure = undefined;
  }

  /**
   * Sync with the current repository, and then move on when the owner chose
   * another. A move that fails is no failed sync: the brain stays where it
   * is, and the next sync tries again.
   */
  async #moving(
    { owner, move }: RepositoryInUse,
    branch: string,
    runOptions: OperationRunOptions,
    sync: () => Promise<PullResult>,
  ): Promise<PullResult> {
    if (!move || move.held) return sync();
    const failed = (reason: string, error: unknown): void => {
      this.#options.logger.warn("Moving to another repository failed", {
        reason,
        error,
      });
      this.#moveFailure = { remoteUrl: move.remoteUrl, reason };
    };
    let pulled: PullResult;
    try {
      pulled = await sync();
    } catch (error) {
      if (!runOptions.signal?.aborted)
        failed("The current repository could not be synced first.", error);
      throw error;
    }
    // The brain takes in what came first: these changes are counted from the
    // repository they came from.
    if (pulled.files.length > 0 || pulled.deletedFiles?.length) return pulled;
    try {
      await moveRepository({
        git: this.#client,
        logger: this.#options.logger,
        move,
        branch,
        current:
          owner && !owner.open ? undefined : this.#netFor(runOptions, owner),
        leavesDeployment: !owner,
        net: {
          baseDir: this.#options.dataDir,
          timeoutMs: this.#options.timeoutMs,
          ...(runOptions.onProgress && { onProgress: runOptions.onProgress }),
        },
        signal: runOptions.signal,
      });
      this.#moveFailure = undefined;
    } catch (error) {
      if (runOptions.signal?.aborted) throw error;
      failed(transferFailure(error), error);
      return pulled;
    }
    const { owner: next } = (await this.#options.repositoryInUse?.()) ?? {};
    if (!next) return pulled;
    const settled = await this.#syncOwner(next, runOptions);
    await move.settled();
    return settled;
  }

  #moveStatus({ held, remoteUrl }: RepositoryMove): NotSyncing {
    if (held) return held;
    const failure = this.#moveFailure;
    return failure?.remoteUrl === remoteUrl
      ? {
          state: "failed",
          reason: `Not moved yet. ${failure.reason} The brain goes on with its current repository, and the next sync tries again.`,
        }
      : {
          state: "pending",
          reason:
            "Moving. The brain goes on with its current repository until the new one has everything.",
        };
  }

  /**
   * Sync with the repository connected in Studio, or commit here while
   * nothing may be transferred.
   */
  async #syncOwner(
    owner: OwnerRemote,
    runOptions: OperationRunOptions,
  ): Promise<PullResult> {
    const { logger, dataDir } = this.#options;
    const { open, remoteUrl } = owner;
    if (!open) return commitWithoutPull(this.#client, logger, dataDir);
    try {
      const pulled = await syncOwnerRepository({
        git: this.#client,
        logger,
        remoteUrl,
        target: open.target,
        reached: open.reached,
        net: this.#netFor(runOptions, owner),
        signal: runOptions.signal,
      });
      this.#ownerFailure = undefined;
      return pulled;
    } catch (error) {
      if (runOptions.signal?.aborted) throw error;
      // Stopped in Studio meanwhile: that is no failure.
      if (!(await this.#options.repositoryInUse?.())?.owner?.open)
        return commitWithoutPull(this.#client, logger, dataDir);
      throw new Error(this.#ownerFailed(owner, error), { cause: error });
    }
  }

  /**
   * Whether the push landed. One that failed leaves its commits here for the
   * next sync, so the brain goes on, and Studio shows the reason.
   */
  async #transferred(
    owner: OwnerRemote,
    push: () => Promise<void>,
  ): Promise<boolean> {
    try {
      await push();
      this.#ownerFailure = undefined;
      return true;
    } catch (error) {
      this.#ownerFailed(owner, error);
      return false;
    }
  }

  #ownerFailed({ remoteUrl }: OwnerRemote, error: unknown): string {
    const reason = transferFailure(error);
    this.#options.logger.warn("Syncing with the connected repository failed", {
      reason,
      error,
    });
    this.#ownerFailure = { remoteUrl, reason };
    return reason;
  }

  /** A push that failed is over once nothing here waits for the next one. */
  #deployedStatus(status: GitSyncStatus): GitSyncStatus {
    const failure = this.#pushFailure;
    return failure === undefined || status.ahead === 0
      ? status
      : {
          ...status,
          notSyncing: {
            state: "failed",
            reason: `Pulled, but not pushed. ${sanitizeMessage(failure, 250)} Changes stay on this server, and the next sync tries again.`,
          },
        };
  }

  #ownerStatus(status: GitSyncStatus, owner: OwnerRemote): GitSyncStatus {
    const failure = this.#ownerFailure;
    const notSyncing: NotSyncing | undefined =
      owner.held ??
      (!owner.open
        ? undefined
        : failure?.remoteUrl === owner.remoteUrl
          ? {
              state: "failed",
              reason: `Failed. ${failure.reason} Changes stay on this server, and the next sync tries again.`,
            }
          : owner.open.reached
            ? undefined
            : {
                state: "pending",
                reason: "Not connected yet. The first sync has not finished.",
              });
    return notSyncing ? { ...status, notSyncing } : status;
  }
}

/** Whether the checkout belongs to a repository connected in Studio. */
async function belongsToOwner(dataDir: string): Promise<boolean> {
  return checkoutTarget(dataDir).then(
    (target) => target !== null,
    () => false,
  );
}

async function getConfirmedReconciliationCheckpoint(
  git: SimpleGit,
  identity: ReconciliationIdentity,
  requireRemoteConfirmation: boolean,
): Promise<GitReconciliationCheckpoint> {
  const checkpoint = await getCurrentReconciliationCheckpoint(git, identity);
  if (
    requireRemoteConfirmation &&
    checkpoint.lastObservedRemoteHead !== checkpoint.lastReconciledGitHead
  ) {
    throw new Error(
      `Git checkpoint is not confirmed; local HEAD ${checkpoint.lastReconciledGitHead} does not match observed remote HEAD ${checkpoint.lastObservedRemoteHead ?? "missing"}`,
    );
  }
  return checkpoint;
}
