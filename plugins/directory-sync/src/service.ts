import {
  CONFLICT_ENTITY_TYPE,
  recordConflictContract,
} from "@brains/contracts";
import { runtimeStateSyncBase } from "./lib/sync-base";
import { resolve } from "node:path";
import type { DirectorySyncContext } from "./lib/sync-context";
import type { FirstPartyJobHandler } from "@brains/sdk/internal/service-runtime";
import type { Logger } from "@brains/utils/logger";
import { DirectorySync } from "./lib/directory-sync";
import { connectGitSync } from "./lib/broker/connect";
import type { BrokerGitSync } from "./lib/broker/git-sync-client";
import {
  createBrokerHealthCheck,
  probeBrokerActivity,
} from "./lib/broker/health";
import { resolveGitRemoteUrl } from "./lib/git-options";
import { checkoutBranch } from "./lib/local-checkout";
import { GIT_CONNECT_REFUSED, refusalMessage } from "./lib/git-connect-refusal";
import {
  createOwnerRecoveryReplay,
  createOwnerRecovery,
  watchAdmission,
  type OwnerRecovery,
} from "./lib/git-owner-replacement";
import type { IGitSync } from "./types";
import type { DirectorySyncConfig } from "./types";
import { DirectorySyncStatusFormatter } from "./formatters/directorySyncStatusFormatter";
import { directorySyncStatusSchema } from "./schemas";
import { directorySyncGitConfigSchema } from "./types/config";
import { getErrorMessage } from "@brains/utils/error";
import { DirectorySyncRequestJobHandler } from "./handlers";
import {
  classJob,
  directorySyncJobHandlers,
} from "./lib/register-job-handlers";
import { RetryScope } from "@brains/utils/retry-backoff";
import { setupAutoSync, setupFileWatcher } from "./lib/auto-sync";
import { setupInitialSync } from "./lib/initial-sync";
import {
  createInterruptedPullRecovery,
  type InterruptedPullRecovery,
} from "./lib/interrupted-pull-recovery";
import { validateSeedContentEntityTypes } from "./lib/file-discovery";
import { setupPeriodicGitSync } from "./lib/git-periodic-sync";
import {
  connectsInStudio,
  isDeployed,
  type OwnerGitSync,
} from "./lib/owner-git";
import type { OwnerGitAccount } from "./lib/owner-git-policy";
import { requestDirectorySync } from "./lib/request-directory-sync";
import type { ConnectionStatus } from "@brains/contracts/owner-connection";
import { DurableEntityExportDispatcher } from "./lib/durable-entity-export-dispatcher";
import { bootstrapContentRemoteFromSeed } from "./lib/content-remote-bootstrap";
import { registerMessageHandlers } from "./lib/message-handlers";
import type { SyncOperationsDeps } from "./lib/sync-operations";
import { DirectorySyncOperationStatusService } from "./lib/directory-sync-operation-status";
import { GitReconciliationService } from "./lib/git-reconciliation";
import {
  deleteBatchStateOf,
  runtimeStatePendingDeletes,
  type PendingDeleteRegistry,
} from "./lib/pending-delete-registry";
import { DirectorySyncWorkspaceProvider } from "./lib/studio-workspace";
import {
  DirectorySyncRuntime,
  type DirectorySyncScheduler,
} from "./lib/directory-sync-runtime";
import {
  createDirectorySyncFacade,
  createGitSyncFacade,
} from "./lib/active-sync-facades";
import "./types/job-augmentation";

export function resolveRuntimeSyncPath(options: {
  configuredSyncPath: string | undefined;
  dataDir: string;
  gitConfigured: boolean;
  gitBrokerCheckout: string | undefined;
}): string {
  if (options.gitConfigured) {
    if (!options.gitBrokerCheckout) {
      throw new Error(
        "Git sync is configured but the broker checkout path is unavailable",
      );
    }
    return options.gitBrokerCheckout;
  }
  return options.configuredSyncPath ?? options.dataDir;
}

/**
 * Directory sync as it runs in one process: the brain's records mirrored to
 * a directory, which is the checkout the git broker owns: with a remote it
 * syncs with that, without one the broker keeps its history here. Its
 * class's lifecycle, on the service runtime: `register` where the class
 * registered, `ready` once the brain is ready, `shutdown` when the package
 * shuts down.
 */
export class DirectorySyncService implements OwnerGitSync {
  private readonly config: DirectorySyncConfig;
  private readonly context: DirectorySyncContext;
  private readonly logger: Logger;
  private syncRequestJob: FirstPartyJobHandler | undefined;
  private directorySync: DirectorySync | undefined;
  private gitSync: IGitSync | undefined;
  /** What the serving role reconciles by when its Git owner holds changes. */
  private admissionWatch:
    { client: BrokerGitSync; recovery: OwnerRecovery } | undefined;
  private operationStatus: DirectorySyncOperationStatusService | undefined;
  private gitReconciliation: GitReconciliationService | undefined;
  private workspaceProvider: DirectorySyncWorkspaceProvider | undefined;
  private studioWorkspaceUrl: string | undefined;
  private runtime = new DirectorySyncRuntime();
  private readonly directorySyncFacade = createDirectorySyncFacade(() =>
    this.requireDirectorySync(),
  );
  private readonly gitSyncFacade = createGitSyncFacade(() =>
    this.requireGitSync(),
  );
  private readonly runtimeScheduler: DirectorySyncScheduler = {
    scheduleTrailing: (key, delayMs, operation): void => {
      this.runtime.scheduleTrailing(key, delayMs, operation);
    },
  };
  private watcherOwned = false;
  private gitBackgroundStarted = false;
  private entityExportDispatcher: DurableEntityExportDispatcher | undefined;
  private stopInitialSync?: () => Promise<void>;
  /** Shared through runtime-state: a pull records, a delete job completes. */
  private readonly pendingDeletes: PendingDeleteRegistry;
  /** Why this start runs without Git, though a checkout was asked for. */
  private gitConnectRefusal: string | undefined;

  /** What Studio connected, once this start read it; null for nothing. */
  private ownerAccount: OwnerGitAccount | null | undefined;
  private stopPeriodicSync: (() => void) | undefined;

  constructor(config: DirectorySyncConfig, context: DirectorySyncContext) {
    this.config = config;
    this.context = context;
    this.logger = context.logger;
    this.pendingDeletes = runtimeStatePendingDeletes(
      context.runtimeState,
      deleteBatchStateOf(context.jobs),
    );
  }

  private getContext(): DirectorySyncContext {
    return this.context;
  }

  private requireDirectorySync(): DirectorySync {
    if (!this.directorySync) {
      throw new Error("DirectorySync service not initialized");
    }
    return this.directorySync;
  }

  private requireGitSync(): IGitSync {
    if (!this.gitSync) {
      throw new Error("GitSync service not initialized");
    }
    return this.gitSync;
  }

  private requireEntityExportDispatcher(): DurableEntityExportDispatcher {
    if (!this.entityExportDispatcher) {
      throw new Error("Durable entity-export dispatcher is unavailable");
    }
    return this.entityExportDispatcher;
  }

  private createEntityExportDispatcher(
    context: DirectorySyncContext,
    runtime: DirectorySyncRuntime,
    directorySync: DirectorySync,
    gitSync: IGitSync | undefined,
  ): DurableEntityExportDispatcher {
    return new DurableEntityExportDispatcher({
      runtime,
      directorySync,
      entityService: context.entityService,
      gitSync,
      ...(gitSync
        ? {
            saveCheckpoint: (checkpoint) =>
              this.requireGitReconciliation().saveCheckpoint(checkpoint),
          }
        : {}),
      operationStatus: this.operationStatus,
      logger: this.logger.child("EntityExportDispatcher"),
      debounceMs: this.config.commitDebounce,
    });
  }

  private bindCleanupAdmission(
    context: DirectorySyncContext,
    directorySync: DirectorySync,
    dispatcher?: DurableEntityExportDispatcher,
  ): void {
    if (dispatcher) {
      directorySync.setCleanupAdmission(() => dispatcher.settleBeforeCleanup());
      return;
    }
    directorySync.setCleanupAdmission(async () => {
      if (await context.entityService.hasPendingEntityExports()) {
        throw new Error(
          "Directory cleanup blocked by pending durable entity exports",
        );
      }
    });
  }

  private requireOperationStatus(): DirectorySyncOperationStatusService {
    if (!this.operationStatus) {
      throw new Error("Directory sync operation status not initialized");
    }
    return this.operationStatus;
  }

  private requireGitReconciliation(): GitReconciliationService {
    if (!this.gitReconciliation) {
      throw new Error("Git reconciliation service not initialized");
    }
    return this.gitReconciliation;
  }

  /** Whether git integration has a configured repository. */
  public hasGitSync(): boolean {
    return this.gitSync !== undefined;
  }

  private common:
    { syncPath: string; recovery: InterruptedPullRecovery } | undefined;

  /**
   * What the class registered before its job handlers: the status
   * template, the sync directory, operation status, its health and the
   * file watcher.
   */
  async registerCommon(): Promise<void> {
    this.common = await this.registerCommonParts(this.context);
  }

  /**
   * What the class registered after its job handlers, which a replay it
   * queues needs: Git, when configured, then the serving role's work, or
   * the worker's cleanup admission.
   */
  async registerRoles(): Promise<void> {
    const context = this.context;
    const common = this.common;
    if (!common) throw new Error("Directory sync registered out of order");
    const { syncPath, recovery } = common;

    if (this.usesGit()) {
      await this.registerGit(context, syncPath, recovery);
    } else {
      // No repository is configured any more, so none is refused or fails.
      if (!context.executionOnly) {
        await this.requireOperationStatus().clearIssues(["connection", "git"]);
      }
      await recovery.requiresRepository();
    }

    if (context.executionOnly) {
      this.bindCleanupAdmission(context, this.requireDirectorySync());
    } else {
      this.registerServingRole(context, recovery);
    }
  }

  /**
   * What every role needs before Git: the status template, the sync
   * directory and operation status; the job handlers follow. Reading operation
   * status is also where a pull left in flight by a previous process shows
   * up, so the recovery handle is created here, once.
   */
  private async registerCommonParts(context: DirectorySyncContext): Promise<{
    syncPath: string;
    recovery: InterruptedPullRecovery;
  }> {
    context.runtime.template("status", {
      name: "status",
      description: "Directory synchronization status",
      schema: directorySyncStatusSchema,
      basePrompt: "",
      formatter: new DirectorySyncStatusFormatter(),
      requiredPermission: "admin",
    });

    const syncPath = resolveRuntimeSyncPath({
      configuredSyncPath: this.config.syncPath,
      dataDir: context.dataDir,
      gitConfigured: this.usesGit(),
      gitBrokerCheckout: context.gitBrokerCheckout,
    });
    this.directorySync = this.createDirectorySync(context, syncPath);
    try {
      await this.directorySync.initializeDirectory();
      this.logger.debug("Directory structure initialized", { path: syncPath });
    } catch (error) {
      this.logger.error("Failed to initialize directory", error);
      throw error;
    }

    this.operationStatus = new DirectorySyncOperationStatusService(
      context.runtimeState,
      context.jobs,
      this.logger.child("OperationStatus"),
      syncPath,
      {
        fileExtension: (entityType: string): string =>
          context.entityService.fileExtension(entityType),
      },
    );
    const recovery = createInterruptedPullRecovery({
      operationStatus: this.operationStatus,
      interruptedPull: await this.operationStatus.initialize({
        executionOnly: context.executionOnly,
      }),
      executionOnly: context.executionOnly,
    });
    this.registerOperationalHealth(context);
    this.gitReconciliation = new GitReconciliationService(context.runtimeState);

    if (!context.executionOnly && this.config.autoSync) {
      setupFileWatcher(
        context,
        this.directorySync,
        syncPath,
        this.operationStatus,
        await this.runtime.acquire(
          async () => new RetryScope({ logger: this.logger }),
          (retries) => retries.dispose(),
        ),
      );
    }

    if (!this.usesGit()) {
      this.logger.debug("No checkout owner for this brain: files only");
    }

    // The Git sync request, declared with the other jobs: the runtime
    // registers them before Git connects.
    if (this.usesGit()) {
      this.syncRequestJob = classJob(
        "sync-request",
        new DirectorySyncRequestJobHandler(
          context,
          () => this.requireDirectorySync(),
          () => this.requireGitSync(),
          this.requireGitReconciliation(),
          this.operationStatus,
        ),
      );
    }

    return { syncPath, recovery };
  }

  private registerOperationalHealth(context: DirectorySyncContext): void {
    if (context.executionOnly) return;
    context.runtime.operationalHealth("git-progress", () =>
      this.requireOperationStatus().getOperationalHealth(),
    );
    if (this.usesGit()) {
      // Refused at this start, or by a sync that first reached it since.
      context.runtime.operationalHealth("git-connection", async () => {
        const refusal =
          this.gitConnectRefusal ??
          (await this.requireOperationStatus().connectionRefusal());
        return refusal
          ? { status: "degraded", message: refusal }
          : { status: "healthy" };
      });
    }
    // Two different questions. The first is what this role believes about
    // its own sync run; the second is whether a checkout owner answers at
    // all, and whether it is still carrying work a previous owner left.
    const socketPath = context.gitBrokerSocket;
    if (!this.usesGit() || socketPath === undefined) return;
    context.runtime.operationalHealth(
      "git-broker",
      createBrokerHealthCheck({
        // A fresh read-only connection. Asking through this role's own
        // client would let a health request reattach, notice a new
        // owner, and schedule durable replay — writes from a read.
        probe: probeBrokerActivity(socketPath),
      }),
    );
  }

  /**
   * Reach the checkout's owner, account for what a previous owner left, and
   * only then let `initialize` mutate the checkout. Every role connects;
   * inherited-work reconciliation and the startup replay are the serving
   * role's alone.
   */
  private async registerGit(
    context: DirectorySyncContext,
    syncPath: string,
    recovery: InterruptedPullRecovery,
  ): Promise<void> {
    // Any of these failing leaves the checkout unreconciled, so each one
    // settles an interrupted pull as a failed recovery.
    const gitSync = await recovery.guard(async () => {
      if (!context.executionOnly) await this.bootstrapContentRemote();
      const connected = await this.connectToGitBroker(
        syncPath,
        this.requireDirectorySync(),
      );
      this.gitSync = connected;
      // A replacement owner holds mutations until someone has accounted
      // for what the lost generation left. Only a scheduling role can do
      // that — the queue and the checkpoint live here — and only one of
      // them should, so the worker never opens admission.
      if (!context.executionOnly) {
        await this.reconcileInheritedWork(
          context,
          connected,
          this.requireDirectorySync(),
        );
      }
      // `initialize` can clone, checkout, and configure the repository. It is
      // intentionally after inherited-work replay: a replacement starts with
      // mutation admission closed, so doing this first would prevent the role
      // from ever reaching the reconciliation that opens it.
      const refusal = await this.initializeCheckout(connected);
      if (refusal) {
        this.gitSync = undefined;
        await connected.cleanup();
        this.gitConnectRefusal = refusal;
        return undefined;
      }
      return connected;
    });
    if (!gitSync) {
      await this.refuseGitConnection(context, recovery);
      return;
    }
    if (!context.executionOnly) {
      await this.requireOperationStatus().clearIssues(["connection"]);
    }
    await this.noteOwnerConnection();
    if (this.isGitConfigured()) {
      this.logger.info("Git integration enabled", {
        repo: this.config.git?.repo,
      });
    } else {
      this.logger.info(
        "Keeping local history of the content, without a remote",
      );
    }

    if (!context.executionOnly && !this.config.initialSync) {
      await this.replayAtStartup(context, gitSync, recovery);
    }
  }

  /**
   * Prepare the checkout, or answer why this start runs without it. A brain
   * that asked for a remote does not start when that fails; one that asked
   * for none starts without history rather than not at all.
   */
  private async initializeCheckout(
    gitSync: BrokerGitSync,
  ): Promise<string | undefined> {
    if (this.isGitConfigured()) {
      const refused = await gitSync.initialize();
      return refused && refusalMessage(refused, this.config.git?.branch);
    }
    try {
      await gitSync.initialize();
      return undefined;
    } catch (error) {
      return `No history is kept of the content: ${getErrorMessage(error)}`;
    }
  }

  /**
   * The content directory and the repository both hold content and nobody
   * said which to keep, or the directory cannot hold local history. Nothing
   * was checked out, cleaned or deleted; this start runs on the brain's own
   * files alone, and says so wherever an operator looks.
   */
  private async refuseGitConnection(
    context: DirectorySyncContext,
    recovery: InterruptedPullRecovery,
  ): Promise<void> {
    const reason = this.gitConnectRefusal ?? GIT_CONNECT_REFUSED;
    this.logger.error(reason, { repo: this.config.git?.repo });
    await recovery.requiresRepository();
    if (context.executionOnly) return;
    await this.requireOperationStatus().recordIssue({
      kind: "connection",
      message: reason,
    });
  }

  /**
   * Without initial sync nothing pulls at startup, so queue whatever the
   * checkout already holds beyond the durable checkpoint. That replay is
   * what recovers a pull a previous process left in flight.
   */
  private replayAtStartup(
    context: DirectorySyncContext,
    gitSync: BrokerGitSync,
    recovery: InterruptedPullRecovery,
  ): Promise<void> {
    return recovery.guard(async () => {
      await recovery.progress();
      await this.requireGitReconciliation().replayAndQueue({
        gitSync,
        directorySync: this.requireDirectorySync(),
        context,
        source: "startup-replay",
        // Runs from onRegister: plugins after this one have no types yet.
        entityTypesIncomplete: true,
      });
      await recovery.succeeded("startup");
    });
  }

  /**
   * What only the serving role registers. An execution-only process runs
   * queued jobs; durable export, auto-sync, initial sync, the Studio
   * workspace, and message handling all belong to the role that schedules.
   */
  private registerServingRole(
    context: DirectorySyncContext,
    recovery: InterruptedPullRecovery,
  ): void {
    const dispatcher = this.createEntityExportDispatcher(
      context,
      this.runtime,
      this.requireDirectorySync(),
      this.gitSync,
    );
    this.entityExportDispatcher = dispatcher;
    this.bindCleanupAdmission(context, this.requireDirectorySync(), dispatcher);
    setupAutoSync(
      context,
      () => this.requireEntityExportDispatcher().wake(),
      this.logger,
      this.config.entityTypes,
      this.operationStatus,
    );

    if (this.config.initialSync) {
      this.stopInitialSync = setupInitialSync({
        context,
        getDirectorySync: () => this.requireDirectorySync(),
        config: this.config,
        logger: this.logger,
        // A revoked owner credential must not lock its owner out of Studio.
        // Scan locally first; the periodic and manual runs do the transfers.
        // Local history has none, so a scan is all of it, and what Studio
        // connected is not read yet.
        gitSync: this.gitSync?.hasRemote() ? this.gitSyncFacade : undefined,
        reconciliation: this.gitSync
          ? this.requireGitReconciliation()
          : undefined,
        recovery: this.gitSync ? recovery.initialSyncRecovery() : undefined,
        operationStatus: this.operationStatus,
      });
    }

    this.workspaceProvider = new DirectorySyncWorkspaceProvider({
      context,
      config: this.config,
      getDirectorySync: (): DirectorySync => this.requireDirectorySync(),
      getGitSync: (): IGitSync | undefined => this.gitSync,
      operationStatus: this.requireOperationStatus(),
      syncInterval: (): number => this.syncInterval(),
    });

    registerMessageHandlers(
      context,
      () => this.requireDirectorySync(),
      this.logger,
      () => this.gitSync,
      () => this.studioWorkspaceUrl,
    );
  }

  /**
   * Directory-sync turns an edit that lost into a conflict. Without the
   * type that holds one, the edit would be dropped, so the brain stops.
   */
  assertConflictsCanBeKept(): void {
    const types = this.getContext().entityService.getEntityTypes();
    if (types.includes(CONFLICT_ENTITY_TYPE)) return;
    throw new Error(
      `directory-sync needs the "${CONFLICT_ENTITY_TYPE}" entity type to keep edits that lose to a newer version. Add "conflict" to this brain, which the core bundle includes.`,
    );
  }

  /** Once the brain is ready, where the class's onReady ran. */
  async ready(): Promise<void> {
    if (this.config.seedContent && this.config.strictSeedEntityTypes) {
      const context = this.getContext();
      await validateSeedContentEntityTypes(
        this.config.syncPath ?? context.dataDir,
        context.entityService,
      );
    }
    await this.requireEntityExportDispatcher().start();
    await this.startBackgroundWork();
    this.studioWorkspaceUrl =
      await this.workspaceProvider?.registerStudioWorkspace();
  }

  /** What its read and sync action run on, for the agent's tools. */
  operationsDeps(): SyncOperationsDeps {
    return {
      directorySync: this.directorySyncFacade,
      context: this.getContext(),
      pluginId: this.context.pluginId,
      gitSync: this.gitSync ? this.gitSyncFacade : undefined,
      gitConnectRefusal: (): string | undefined =>
        this.isGitConfigured() ? this.gitConnectRefusal : undefined,
      noHistory: (): string | undefined =>
        this.isGitConfigured() ? undefined : this.gitConnectRefusal,
      operationStatus: this.operationStatus,
    };
  }

  /** When the package shuts down, where the class's onShutdown ran. */
  async shutdown(): Promise<void> {
    try {
      await this.stopInitialSync?.();
      await this.workspaceProvider?.unregisterStudioWorkspace();
    } finally {
      await this.stopGeneration(this.runtime, this.directorySync, this.gitSync);
    }

    this.watcherOwned = false;
    this.gitBackgroundStarted = false;
    this.entityExportDispatcher = undefined;
  }

  public getDirectorySync(): DirectorySync | undefined {
    return this.directorySync;
  }

  private createDirectorySync(
    context: DirectorySyncContext,
    syncPath: string,
  ): DirectorySync {
    return new DirectorySync(
      {
        syncPath,
        autoSync: this.config.autoSync,
        watchInterval: this.config.watchInterval,
        includeMetadata: this.config.includeMetadata,
        entityTypes: this.config.entityTypes,
        deleteOnFileRemoval: this.config.deleteOnFileRemoval,
        maxImportFileBytes: this.config.maxImportFileBytes,
        maxAssetImportBytes: this.config.maxAssetImportBytes,
        entityService: context.entityService,
        logger: context.logger,
        conflicts: {
          base: runtimeStateSyncBase(context.runtimeState),
          // Unanswered when the conflict service is not running here; the
          // file then stays as it is until one answers.
          record: async (request): Promise<boolean> =>
            (
              await context.runtime.messaging.request(
                recordConflictContract,
                request,
              )
            ).status === "answered",
        },
      },
      this.pendingDeletes,
    );
  }

  /**
   * Whether this start works on a checkout: one with a remote, or the
   * content directory itself for local history. The supervisor decides the
   * latter by starting an owner for it; a role without one keeps files only.
   */
  private usesGit(): boolean {
    if (this.isGitConfigured()) return true;
    const { gitBrokerSocket, gitBrokerCheckout, dataDir } = this.context;
    return (
      gitBrokerSocket !== undefined &&
      gitBrokerCheckout !== undefined &&
      // Never move a brain's content to where the owner happens to look.
      resolve(this.config.syncPath ?? dataDir) === resolve(gitBrokerCheckout)
    );
  }

  /**
   * Follow what Studio connected: how often to check it, and a sync now,
   * which makes the connection or finishes one that was held up. What a
   * start finds is left to the periodic sync, as a repository from
   * brain.yaml would be after the local files are in.
   */
  async followOwner(account: OwnerGitAccount | null): Promise<void> {
    const atStart = this.ownerAccount === undefined;
    const interval = this.syncInterval();
    this.ownerAccount = account;
    if (!this.gitBackgroundStarted) return;
    if (this.syncInterval() !== interval) this.startPeriodicSync();
    if (atStart) return;
    if (!account) {
      // Not awaited: a transfer that runs still would hold up the stop.
      this.runtime.scheduleTrailing("git-connection", 0, async () => {
        // Back to the repository in brain.yaml, which lacks what changed.
        if (this.isGitConfigured()) await this.syncWithConnected();
        await this.noteOwnerConnection();
      });
      return;
    }
    await this.syncWithConnected();
  }

  /** Queue a sync, after what Studio connected has changed. */
  private async syncWithConnected(): Promise<void> {
    try {
      await requestDirectorySync({
        context: this.context,
        directorySync: this.directorySyncFacade,
        source: "studio:connection",
        gitSync: this.gitSyncFacade,
        operationStatus: this.requireOperationStatus(),
      });
    } catch (error) {
      // The connection stands, and the next periodic sync makes it.
      this.logger.warn("The first sync with the repository did not start", {
        error,
      });
    }
  }

  /** How syncing with the connected repository stands, for Studio. */
  async ownerStatus(): Promise<ConnectionStatus | undefined> {
    const { gitSync } = this;
    if (!gitSync) return undefined;
    // Asked behind the operation that runs: a long one is the answer.
    const status = await Promise.race([
      gitSync.getStatus().catch(() => undefined),
      Bun.sleep(3_000).then(() => "busy" as const),
    ]);
    if (status === "busy")
      return { text: "A sync is running.", ok: true, pending: true };
    if (!status?.isRepo)
      return { text: "Failed. The sync process does not answer.", ok: false };
    const held = status.notSyncing ?? status.moving;
    if (!held) return { text: "Connected", ok: true };
    const pending = held.state === "pending";
    return {
      text: held.reason,
      ok: pending && held === status.moving,
      pending,
    };
  }

  /** Why Studio can't connect a repository to this brain as it runs. */
  cannotConnect(): string | undefined {
    if (this.gitSync) return undefined;
    return (
      this.gitConnectRefusal ??
      "This brain runs without its sync process, so no repository can be connected. Ask the operator to check it."
    );
  }

  /**
   * Record why a connection saved in Studio can't be used, or that nothing is
   * wrong with it any more: Sync and the health check read it there.
   */
  private async noteOwnerConnection(): Promise<void> {
    const { gitSync } = this;
    if (!gitSync || !connectsInStudio(this.config)) return;
    try {
      const { connected, notSyncing } = await gitSync.getStatus();
      const status = this.requireOperationStatus();
      if (notSyncing?.state === "attention")
        await status.recordIssue({
          kind: "connection",
          message: notSyncing.reason,
        });
      // A refused first connection to the one in brain.yaml stands.
      else if (connected || !this.isGitConfigured())
        await status.clearIssues(["connection"]);
    } catch (error) {
      this.logger.debug("The connection's status is not known", { error });
    }
  }

  private syncInterval(): number {
    return this.ownerAccount?.interval ?? this.config.syncInterval;
  }

  /** Whether a remote is configured. */
  private isGitConfigured(): boolean {
    return isDeployed(this.config);
  }

  private async bootstrapContentRemote(): Promise<void> {
    const git = this.config.git;
    if (!git) return;

    await bootstrapContentRemoteFromSeed({
      gitUrl: git.gitUrl,
      branch: git.branch,
      seedContentPath: this.config.seedContentPath,
      bootstrapFromSeed: git.bootstrapFromSeed,
      authorName: git.authorName,
      authorEmail: git.authorEmail,
      logger: this.logger.child("ContentRemoteBootstrap"),
    });
  }

  /**
   * Reach the checkout's owner. This role executes no Git itself, and there is
   * no in-process path to fall back to: a missing socket fails registration
   * rather than quietly making this process a second owner.
   *
   * The token stays in this role's configuration and never reaches the broker;
   * the broker resolves its own authenticated remote from the same brain.yaml.
   */
  private async connectToGitBroker(
    syncPath: string,
    directorySync: DirectorySync,
  ): Promise<BrokerGitSync> {
    const git = this.config.git ?? directorySyncGitConfigSchema.parse({});
    const attached: { gitSync?: BrokerGitSync } = {};
    const ownerRecovery = this.getContext().executionOnly
      ? undefined
      : createOwnerRecovery({
          logger: this.logger.child("GitOwner"),
          scheduler: this.runtimeScheduler,
          replay: createOwnerRecoveryReplay({
            client: (): BrokerGitSync | undefined => attached.gitSync,
            replay: async (client): Promise<void> => {
              await this.requireGitReconciliation().replayAndQueue({
                gitSync: client,
                directorySync,
                context: this.getContext(),
                source: "broker-replacement-replay",
              });
            },
          }),
        });

    const gitSync = await connectGitSync({
      socketPath: this.getContext().gitBrokerSocket,
      checkoutPath: syncPath,
      branch: this.isGitConfigured()
        ? git.branch
        : await checkoutBranch(syncPath, git.branch),
      remoteUrl: resolveGitRemoteUrl({
        logger: this.logger,
        dataDir: syncPath,
        repo: git.repo,
        gitUrl: git.gitUrl,
      }),
      logger: this.logger.child("GitSync"),
      ...(connectsInStudio(this.config)
        ? {
            ownerConnected: (): boolean => Boolean(this.ownerAccount),
            onPulled: (): Promise<void> => this.noteOwnerConnection(),
          }
        : {}),
      // Only a scheduling role reconciles. Connection loss schedules the
      // work immediately; waiting for a later Git call could leave a quiet
      // checkout closed forever after replacement.
      ...(ownerRecovery
        ? {
            onOwnerUnavailable: (): void => {
              ownerRecovery.replaced("pending replacement");
            },
          }
        : {}),
    });
    attached.gitSync = gitSync;
    if (ownerRecovery) {
      this.admissionWatch = { client: gitSync, recovery: ownerRecovery };
    }
    return gitSync;
  }

  /**
   * Account for whatever the previous owner left, then reopen admission.
   *
   * Replaying from the durable checkpoint queues anything that reached the
   * checkout without being enqueued, and queues nothing if the lost
   * operation never landed. Only reads are needed for that, which is why
   * the broker keeps them open while it holds mutations.
   */
  private async reconcileInheritedWork(
    context: DirectorySyncContext,
    gitSync: BrokerGitSync,
    directorySync: DirectorySync,
  ): Promise<void> {
    await gitSync.reopenAdmission(async () => {
      this.logger.warn(
        "Git owner is holding mutations; reconciling inherited work",
      );
      await this.requireGitReconciliation().replayAndQueue({
        gitSync,
        directorySync,
        context,
        source: "inherited-work-replay",
        // Called while plugins register: those after this one have no entity
        // types yet.
        entityTypesIncomplete: true,
      });
    });
  }

  private async startBackgroundWork(): Promise<void> {
    const directorySync = this.requireDirectorySync();
    if (this.config.autoSync && !this.watcherOwned) {
      await this.runtime.acquire(
        () => directorySync.startWatching(),
        () => directorySync.stopWatching(),
      );
      this.watcherOwned = true;
    }

    if (!this.gitSync || this.gitBackgroundStarted) return;
    if (this.admissionWatch) {
      watchAdmission({ runtime: this.runtime, ...this.admissionWatch });
    }
    this.startPeriodicSync();
    this.gitBackgroundStarted = true;
  }

  private startPeriodicSync(): void {
    this.stopPeriodicSync?.();
    if (!this.gitSync || !this.config.autoSync) return;
    this.stopPeriodicSync = setupPeriodicGitSync({
      gitSync: this.gitSync,
      directorySync: this.requireDirectorySync(),
      context: this.getContext(),
      intervalMinutes: this.syncInterval(),
      logger: this.logger.child("GitPeriodicSync"),
      runtime: this.runtime,
      reconciliation: this.requireGitReconciliation(),
      operationStatus: this.operationStatus,
      historyPurgeDelayHours: this.config.historyPurgeDelay,
    });
  }

  private async stopGeneration(
    runtime: DirectorySyncRuntime,
    directorySync: DirectorySync | undefined,
    gitSync: IGitSync | undefined,
  ): Promise<void> {
    const failures: unknown[] = [];
    try {
      await runtime.close();
    } catch (error) {
      failures.push(error);
    }
    try {
      await directorySync?.stopWatching();
    } catch (error) {
      failures.push(error);
    }
    // The runtime has joined its timers and watcher. Flush writes that were
    // still debounced while the checkout and export checkpoint are available.
    try {
      await this.entityExportDispatcher?.flushOnShutdown();
    } catch (error) {
      failures.push(error);
    }
    try {
      await gitSync?.cleanup();
    } catch (error) {
      failures.push(error);
    }
    if (failures.length > 0) throw failures[0];
  }

  /**
   * The jobs its class handled, as it registered them: the seven every
   * role runs, then the Git sync request when Git is configured.
   */
  jobHandlers(): FirstPartyJobHandler[] {
    return [
      ...directorySyncJobHandlers(
        this.context,
        this.directorySyncFacade,
        this.logger,
        () => this.requireDirectorySync(),
        this.requireOperationStatus(),
        this.requireGitReconciliation(),
      ),
      ...(this.syncRequestJob ? [this.syncRequestJob] : []),
    ];
  }
}
