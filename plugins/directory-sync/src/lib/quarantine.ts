import type { ImportResult } from "../types.js";
import { isEntityValidationError } from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { isNotFoundError } from "@brains/utils/predicates";
import { z } from "@brains/utils/zod";
import { appendFile, readFile, rename, rm } from "fs/promises";
import { join } from "path";
import { linkOnPath, refuseLinks } from "./content-links";
import { resolveInSyncPath } from "./path-utils";

const ERROR_LOG = ".import-errors.log";

// Read by shape, as an error can come from another class copy; on its own,
// or as what a validation error found.
const refusedTextSchema = z.object({
  name: z.literal("RefusedTextError"),
  message: z.string(),
});
const refusalSchema = z.union([
  refusedTextSchema,
  z
    .object({ originalError: refusedTextSchema })
    .transform(({ originalError }) => originalError),
]);

/**
 * Why a file's text does not read as its type's sections, when that is all
 * that is wrong with the file. It stays where its author keeps it, and the
 * sync lists it, until they give the text a place.
 */
export function refusedFileText(error: unknown): string | undefined {
  const refused = refusalSchema.safeParse(error);
  return refused.success
    ? `The file is left as written, and the brain has not read it. ${refused.data.message}`
    : undefined;
}

export class Quarantine {
  private logger: Logger;
  private syncPath: string;
  constructor(logger: Logger, syncPath: string) {
    this.logger = logger;
    this.syncPath = syncPath;
  }

  /** Where quarantined files are logged, unless a link stands there. */
  private async errorLogPath(): Promise<string | undefined> {
    const link = await linkOnPath(this.syncPath, ERROR_LOG);
    if (link === undefined) return join(this.syncPath, ERROR_LOG);
    this.logger.warn("The import error log is a symbolic link, not written", {
      path: link,
    });
    return undefined;
  }

  isValidationError(error: unknown): boolean {
    // A live cross-entity policy can refuse valid source. Leave that file in
    // place so the next import can retry after the policy changes.
    if (
      error instanceof Error &&
      error.name === "EntityValidationError" &&
      "phase" in error &&
      error.phase === "persist"
    )
      return false;
    return (
      refusedFileText(error) === undefined && isEntityValidationError(error)
    );
  }

  async quarantineInvalidFile(
    filePath: string,
    error: unknown,
    result: ImportResult,
    resolveFilePath: (filePath: string) => string,
  ): Promise<void> {
    const fullPath = resolveFilePath(filePath);
    const quarantinePath = `${fullPath}.invalid`;

    try {
      await refuseLinks(this.syncPath, fullPath, quarantinePath);
      await rename(fullPath, quarantinePath);
      result.quarantined++;
      result.quarantinedFiles.push(filePath);

      const errorLogPath = await this.errorLogPath();
      const timestamp = new Date().toISOString();
      const errorMessage = getErrorMessage(error);
      const logEntry = `${timestamp} - ${filePath}: ${errorMessage}\n\u2192 ${filePath}.invalid\n\n`;

      if (errorLogPath) await appendFile(errorLogPath, logEntry);

      this.logger.warn("Quarantined invalid entity file", {
        originalPath: filePath,
        quarantinePath: `${filePath}.invalid`,
        error: errorMessage,
      });
    } catch (renameError) {
      this.logger.error("Failed to quarantine invalid file", {
        path: filePath,
        error: renameError,
      });
      result.failed++;
      result.errors.push({
        path: filePath,
        error: "Failed to quarantine invalid file",
      });
    }
  }

  async markAsRecoveredIfNeeded(filePath: string): Promise<void> {
    try {
      const quarantinePath = `${resolveInSyncPath(this.syncPath, filePath)}.invalid`;
      await refuseLinks(this.syncPath, quarantinePath);
      await rm(quarantinePath, { force: true });
    } catch (error) {
      this.logger.debug("Could not retire recovered quarantine artifact", {
        path: filePath,
        error,
      });
    }

    const errorLogPath = await this.errorLogPath();
    if (!errorLogPath) return;
    try {
      const logContent = await readFile(errorLogPath, "utf-8");
      const failureToken = ` - ${filePath}:`;
      const recoveryToken = ` - [RECOVERED] ${filePath}`;
      if (
        logContent.lastIndexOf(failureToken) <=
        logContent.lastIndexOf(recoveryToken)
      ) {
        return;
      }

      const timestamp = new Date().toISOString();
      await appendFile(
        errorLogPath,
        `${timestamp} - [RECOVERED] ${filePath}\n`,
      );
      this.logger.debug("Marked file as recovered in error log", {
        path: filePath,
      });
    } catch (error) {
      if (isNotFoundError(error)) return;
      this.logger.debug("Could not update error log for recovered file", {
        path: filePath,
        error,
      });
    }
  }
}
