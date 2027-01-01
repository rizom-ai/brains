import type { ServiceEntityMirrorClient } from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { Logger } from "@brains/utils/logger";
import { getErrorMessage } from "@brains/utils/error";
import type { ImportResult, RawEntity } from "../types";
import type { ImageJobQueueDeps } from "./image-job-queue";
import { refusedFileText, type Quarantine } from "./quarantine";
import { resolveInSyncPath } from "./path-utils";

export interface ImportDeserializationDeps {
  entityService: ServiceEntityMirrorClient;
  logger: Logger;
  quarantine: Quarantine;
  imageJobQueue: ImageJobQueueDeps;
}

export async function deserializeImportEntity(
  deps: ImportDeserializationDeps,
  rawEntity: RawEntity,
  filePath: string,
  result: ImportResult,
): Promise<Partial<BaseEntity> | undefined> {
  try {
    return deps.entityService.deserializeEntity(
      rawEntity.content,
      rawEntity.entityType,
    );
  } catch (error) {
    if (deps.quarantine.isValidationError(error)) {
      await deps.quarantine.quarantineInvalidFile(
        filePath,
        error,
        result,
        (fp) => resolveInSyncPath(deps.imageJobQueue.syncPath, fp),
      );
      return undefined;
    }

    // Text that does not read as its type's sections, and errors that are
    // transient (e.g., "No adapter registered"), leave the file in place:
    // just record the failure
    result.failed++;
    result.errors.push({
      path: filePath,
      error:
        refusedFileText(error) ??
        (error instanceof Error
          ? `Deserialization error (file not quarantined): ${error.message}`
          : String(error)),
    });
    deps.logger.warn("Failed to deserialize entity (not quarantined)", {
      path: filePath,
      entityType: rawEntity.entityType,
      id: rawEntity.id,
      error: getErrorMessage(error),
    });
    return undefined;
  }
}
