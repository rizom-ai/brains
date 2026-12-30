import { isDocumentSidecarFile } from "../lib/document-file-utils";
import type { DirectorySyncCore } from "../lib/sync-context";
import type { Logger } from "@brains/utils/logger";
import type { ProgressReporter } from "@brains/utils/progress";
import type { DirectoryProjectionBatchRef, IDirectorySync } from "../types";
import {
  directoryDeleteJobSchema,
  type DeleteResult,
  type DirectoryDeleteJobData,
  type DirectoryDeleteJobResult,
  type DirectoryDeleteTarget,
} from "../types";
import {
  runDirectoryProjectionBatchChild,
  settleDirectoryProjectionBatchChild,
} from "../lib/projection-batch-job";

export class DirectoryDeleteJobHandler {
  /** The data the queue hands this job, as its schema parses it. */
  readonly schema: typeof directoryDeleteJobSchema = directoryDeleteJobSchema;
  private readonly logger: Logger;
  private context: DirectorySyncCore;
  private readonly directorySync: IDirectorySync;

  constructor(
    logger: Logger,
    context: DirectorySyncCore,
    directorySync: IDirectorySync,
  ) {
    this.logger = logger;
    this.context = context;
    this.directorySync = directorySync;
  }

  public async process(
    data: DirectoryDeleteJobData,
    _jobId: string,
    progressReporter: ProgressReporter,
  ): Promise<DirectoryDeleteJobResult> {
    return runDirectoryProjectionBatchChild(
      this.context,
      data,
      _jobId,
      async (): Promise<DirectoryDeleteJobResult> => {
        const validatedData = directoryDeleteJobSchema.parse(data);
        const isBatch = "deletions" in validatedData;
        const deletions = isBatch ? validatedData.deletions : [validatedData];

        await progressReporter.report({
          progress: 0,
          total: deletions.length,
          message:
            deletions.length === 1
              ? `Deleting ${deletions[0]?.entityType}:${deletions[0]?.entityId}`
              : `Deleting ${deletions.length} entities`,
        });

        const results: DeleteResult[] = [];
        for (const [index, deletion] of deletions.entries()) {
          results.push(
            await this.deleteEntity(
              deletion,
              index + 1,
              deletions.length,
              progressReporter,
              validatedData.projectionBatch,
            ),
          );
        }

        if (isBatch) return results;
        const result = results[0];
        if (!result) throw new Error("Directory delete job has no targets");
        return result;
      },
    );
  }

  public async onTerminalSuccess(
    data: DirectoryDeleteJobData,
    jobId: string,
  ): Promise<void> {
    await settleDirectoryProjectionBatchChild(
      this.context,
      data,
      jobId,
      "completed",
    );
  }

  public async onTerminalError(
    _error: Error,
    data: DirectoryDeleteJobData,
    jobId: string,
  ): Promise<void> {
    await settleDirectoryProjectionBatchChild(
      this.context,
      data,
      jobId,
      "failed",
    );
  }

  public summarizeDataForLog(
    data: DirectoryDeleteJobData,
  ): Record<string, unknown> {
    if ("deletions" in data) return { deletionCount: data.deletions.length };
    return {
      entityId: data.entityId,
      entityType: data.entityType,
      filePath: data.filePath,
    };
  }

  private async deleteEntity(
    deletion: DirectoryDeleteTarget,
    progress: number,
    total: number,
    progressReporter: ProgressReporter,
    projectionBatch?: DirectoryProjectionBatchRef,
  ): Promise<DeleteResult> {
    this.logger.info("Processing entity deletion for removed file", deletion);

    // An entity can have several files, such as an image left beside an
    // older format. Removing one must not delete what another still holds;
    // importing the survivor makes it the entity's content. The removed file
    // itself counts: git rewrites a pulled file by removing and recreating it,
    // so a removal seen in between is only real if the file is still gone.
    const remaining = await this.remainingFiles(deletion);
    if (remaining.length > 0) {
      this.logger.info("Kept entity another of its files still holds", {
        ...deletion,
        remaining,
      });
      // Under the job's own batch: a delete job of a durable sync runs
      // inside its root, which a batch of another identity cannot join.
      await this.directorySync.importEntities(remaining, projectionBatch);
      await progressReporter.report({
        progress,
        total,
        message: `Kept ${deletion.entityType}:${deletion.entityId}`,
      });
      await this.directorySync.completePendingDelete(
        deletion.entityType,
        deletion.entityId,
        deletion.filePath,
      );
      return { deleted: false, ...deletion };
    }

    try {
      const outcome = await this.directorySync.deleteForRemovedFile(
        deletion.entityType,
        deletion.entityId,
      );
      const deleted = outcome === "deleted";

      if (deleted) {
        this.logger.info("Successfully deleted entity for removed file", {
          entityId: deletion.entityId,
          entityType: deletion.entityType,
        });
      } else if (outcome === "kept") {
        this.logger.info(
          "Kept an entity that changed since its file was last written",
          { entityId: deletion.entityId, entityType: deletion.entityType },
        );
      } else {
        this.logger.warn("Entity not found in database", {
          entityId: deletion.entityId,
          entityType: deletion.entityType,
        });
      }

      await progressReporter.report({
        progress,
        total,
        message: `Deleted ${deletion.entityType}:${deletion.entityId}`,
      });

      await this.directorySync.completePendingDelete(
        deletion.entityType,
        deletion.entityId,
        deletion.filePath,
      );

      return { deleted, ...deletion };
    } catch (error) {
      this.logger.error("Failed to delete entity", { ...deletion, error });
      throw error;
    }
  }

  /** The files on disk that hold the entity; a document's sidecar alone does not. */
  private async remainingFiles(
    deletion: DirectoryDeleteTarget,
  ): Promise<string[]> {
    const candidates = [
      ...new Set([
        deletion.filePath,
        ...this.directorySync.fileOps.getEntityDeletePaths(
          deletion.entityType,
          deletion.entityId,
        ),
      ]),
    ].filter((path) => !isDocumentSidecarFile(path));
    const present = await Promise.all(
      candidates.map((path) => this.directorySync.fileOps.fileExists(path)),
    );
    return candidates.filter((_, index) => present[index]);
  }
}
