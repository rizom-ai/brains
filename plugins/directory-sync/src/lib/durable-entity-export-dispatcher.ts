import {
  SerialQueue,
  type ContentVisibility,
} from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import type { GitReconciliationCheckpoint, IGitSync } from "../types";
import type { DirectorySyncOperationStatusService } from "./directory-sync-operation-status";
import type { DirectorySyncRuntime } from "./directory-sync-runtime";
import {
  drainDurableEntityExports,
  isRefusedExport,
  type DurableEntityExportFailure,
  type DurableEntityExportIntent,
} from "./durable-entity-export";

import { EntityPlacementError } from "./entity-placement-error";
import type {
  PendingDelete,
  PendingDeleteTarget,
} from "./pending-delete-registry";

const DEFAULT_RECONCILIATION_INTERVAL_MS = 5_000;
const MAX_DRAIN_PASSES = 100;

/** Every other change is exported; the files of these could not be changed. */
class EntityExportsFailedError extends Error {
  readonly failures: readonly DurableEntityExportFailure[];

  constructor(failures: readonly DurableEntityExportFailure[]) {
    const names = failures.map(
      ({ intent }) => `${intent.entityType}/${intent.entityId}`,
    );
    const first = failures[0]?.error;
    super(
      `${names.length === 1 ? names[0] : `${names.length} entries, ${names[0]} among them,`} could not be exported: ${getErrorMessage(first)}`,
      { cause: first },
    );
    this.name = "EntityExportsFailedError";
    this.failures = failures;
  }
}

export interface DurableEntityExportEntityService {
  listPendingEntityExports(): Promise<DurableEntityExportIntent[]>;
  hasPendingEntityExports(): Promise<boolean>;
  acknowledgeEntityExports(request: {
    intents: readonly DurableEntityExportIntent[];
  }): Promise<number>;
  getEntityRaw(request: {
    entityType: string;
    id: string;
    visibilityScope?: ContentVisibility;
    source?: true;
  }): Promise<BaseEntity | null>;
}

export interface DurableEntityExportDirectory {
  pendingDelete(
    entityType: string,
    entityId: string,
  ): Promise<PendingDelete | undefined>;
  completePendingDelete(
    entityType: string,
    entityId: string,
    filePath: string,
  ): Promise<void>;
  /** Remove the files, and the recorded version, of an entity that is gone. */
  removeEntityFiles(entityType: string, entityId: string): Promise<void>;
  /** Write an entity's file, keeping an edit the file holds as a conflict. */
  writeEntityFile(entity: BaseEntity): Promise<void>;
}

export interface DurableEntityExportDispatcherOptions {
  runtime: DirectorySyncRuntime;
  directorySync: DurableEntityExportDirectory;
  entityService: DurableEntityExportEntityService;
  gitSync?: IGitSync | undefined;
  saveCheckpoint?:
    ((checkpoint: GitReconciliationCheckpoint) => Promise<void>) | undefined;
  operationStatus?: DirectorySyncOperationStatusService | undefined;
  logger: Logger;
  debounceMs: number;
  reconciliationIntervalMs?: number | undefined;
}

/**
 * Web/Git-owner consumer for the transactional entity-export outbox.
 *
 * Events call wake() for latency. The reconciliation schedule is the durable
 * admission path for intents committed by other processes or without an event.
 */
export class DurableEntityExportDispatcher {
  private readonly queue = new SerialQueue();
  private readonly runtime: DirectorySyncRuntime;
  private readonly directorySync: DurableEntityExportDirectory;
  private readonly entityService: DurableEntityExportDispatcherOptions["entityService"];
  private readonly gitSync: IGitSync | undefined;
  private readonly saveCheckpoint:
    ((checkpoint: GitReconciliationCheckpoint) => Promise<void>) | undefined;
  private readonly operationStatus:
    DirectorySyncOperationStatusService | undefined;
  private readonly logger: Logger;
  private readonly debounceMs: number;
  private readonly reconciliationIntervalMs: number;
  private started = false;

  constructor(options: DurableEntityExportDispatcherOptions) {
    this.runtime = options.runtime;
    this.directorySync = options.directorySync;
    this.entityService = options.entityService;
    this.gitSync = options.gitSync;
    this.saveCheckpoint = options.saveCheckpoint;
    this.operationStatus = options.operationStatus;
    this.logger = options.logger;
    this.debounceMs = options.debounceMs;
    this.reconciliationIntervalMs =
      options.reconciliationIntervalMs ?? DEFAULT_RECONCILIATION_INTERVAL_MS;
  }

  /** Drain startup backlog, then own steady-state cross-process admission. */
  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    this.runtime.schedulePeriodic(this.reconciliationIntervalMs, (signal) =>
      this.reconcilePending(signal),
    );
    await this.reconcilePending();
  }

  /** Best-effort latency wakeup; correctness does not depend on this call. */
  wake(): void {
    this.runtime.scheduleTrailing(
      "durable-entity-export",
      this.debounceMs,
      () => this.attemptDrain(),
    );
  }

  /** Only the serving role that reached ready owns a final export pass. */
  async flushOnShutdown(): Promise<void> {
    if (!this.started) return;
    if (await this.entityService.hasPendingEntityExports()) {
      await this.settleBeforeCleanup();
    }
  }

  /** Cleanup admission is synchronous with settlement and fails closed. */
  async settleBeforeCleanup(): Promise<void> {
    try {
      if (!(await this.drain())) {
        throw new Error("Durable entity exports did not settle");
      }
    } catch (error) {
      await this.recordFailure(error);
      this.wake();
      throw error;
    }
  }

  private async reconcilePending(signal?: AbortSignal): Promise<void> {
    try {
      signal?.throwIfAborted();
      if (!(await this.entityService.hasPendingEntityExports())) return;
      signal?.throwIfAborted();
      if (!(await this.drain())) this.wake();
    } catch (error) {
      if (signal?.aborted) return;
      await this.recordFailure(error);
      this.wake();
    }
  }

  private async attemptDrain(): Promise<void> {
    try {
      if (!(await this.drain())) this.wake();
    } catch (error) {
      await this.recordFailure(error);
      this.wake();
    }
  }

  /**
   * True once nothing is pending. False when every pass made progress but
   * writes kept arriving: a later drain continues, which is not a failure.
   */
  private async drain(): Promise<boolean> {
    return this.queue.run(() => this.drainPass(MAX_DRAIN_PASSES, false));
  }

  private async drainPass(
    remainingPasses: number,
    pushedBefore: boolean,
  ): Promise<boolean> {
    const baseDeps = {
      listPendingEntityExports: (): ReturnType<
        DurableEntityExportDispatcherOptions["entityService"]["listPendingEntityExports"]
      > => this.entityService.listPendingEntityExports(),
      // Exports read authored source, never preview-expanded content, and
      // asset references rather than materialized bytes.
      getEntity: (request: {
        entityType: string;
        id: string;
        visibilityScope?: ContentVisibility;
        source?: true;
      }): Promise<BaseEntity | null> =>
        this.entityService.getEntityRaw({
          ...request,
        }),
      writeEntity: async (entity: BaseEntity): Promise<void> => {
        try {
          await this.directorySync.writeEntityFile(entity);
        } catch (error) {
          if (isRefusedExport(error)) {
            // Persist the standing issue before the helper acknowledges this
            // refusal. Status-store failures must keep the intent retryable.
            this.logger.warn("Entity placement refused", { error });
            const next =
              error instanceof EntityPlacementError
                ? ""
                : " Then save this entry again.";
            // It is refused now, whatever an earlier try failed on.
            await this.operationStatus?.clearEntityIssues({
              entityType: entity.entityType,
              entityId: entity.id,
            });
            await this.operationStatus?.recordIssue({
              kind: "placement",
              path: `${entity.entityType}/${entity.id}`,
              message: `Saved but not exported: ${error.message}${next}`,
            });
          }
          throw error;
        }
        await this.operationStatus?.clearEntityIssues({
          entityType: entity.entityType,
          entityId: entity.id,
        });
      },
      deleteEntityFile: async (
        entityType: string,
        entityId: string,
      ): Promise<void> => {
        await this.directorySync.removeEntityFiles(entityType, entityId);
      },
      pendingRemoteDelete: (
        entityType: string,
        entityId: string,
      ): Promise<PendingDelete | undefined> =>
        this.directorySync.pendingDelete(entityType, entityId),
      completeRemoteDelete: (target: PendingDeleteTarget): Promise<void> =>
        this.directorySync.completePendingDelete(
          target.entityType,
          target.entityId,
          target.filePath,
        ),
      acknowledgeEntityExports: async (
        request: Parameters<
          DurableEntityExportEntityService["acknowledgeEntityExports"]
        >[0],
      ): Promise<number> => {
        for (const intent of request.intents) {
          if (intent.operation === "delete") {
            await this.operationStatus?.clearEntityIssues(intent);
          }
        }
        return this.entityService.acknowledgeEntityExports(request);
      },
    };
    const gitSync = this.gitSync;
    const saveCheckpoint = this.saveCheckpoint;
    const result = gitSync
      ? await drainDurableEntityExports({
          ...baseDeps,
          commitAndPush: () => gitSync.commitAndPush(),
          saveCheckpoint: async (checkpoint): Promise<void> => {
            if (!saveCheckpoint) {
              throw new Error(
                "Git export checkpoint persistence is unavailable; durable intents remain pending",
              );
            }
            await saveCheckpoint(checkpoint);
          },
        })
      : await drainDurableEntityExports(baseDeps);

    const pushed = pushedBefore || result.pushed;
    if (!(await this.entityService.hasPendingEntityExports())) {
      await this.operationStatus?.exportsDrained(pushed);
      return true;
    }
    if (result.failures.length > 0) {
      await this.operationStatus?.exportsDrained(pushed);
      throw new EntityExportsFailedError(result.failures);
    }
    if (result.processed === 0) {
      throw new Error("Durable entity exports could not make progress");
    }
    if (remainingPasses <= 1) return false;
    return this.drainPass(remainingPasses - 1, pushed);
  }

  private async recordFailure(error: unknown): Promise<void> {
    this.logger.error("Durable entity export failed", { error });
    try {
      if (error instanceof EntityExportsFailedError) {
        await this.operationStatus?.recordExportFailures(
          error.failures.map(({ intent, error: reason }) => ({
            entityType: intent.entityType,
            entityId: intent.entityId,
            message: `${intent.operation === "delete" ? "Deleted, but its file is still there" : "Saved but not exported"}: ${getErrorMessage(reason)}`,
          })),
        );
        return;
      }
      await this.operationStatus?.recordIssue({
        kind: "export",
        message: getErrorMessage(error, "Entity export failed"),
      });
    } catch (statusError) {
      this.logger.error("Failed to record durable entity export issue", {
        error: statusError,
      });
    }
  }
}
