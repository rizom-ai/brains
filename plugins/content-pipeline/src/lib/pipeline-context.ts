import type {
  ClassRuntimeState,
  ServiceAttachments,
  ServiceClassJobs,
  ServiceEntityReads,
  ServiceEntityWrites,
  ServicePermissions,
} from "@brains/sdk/internal/service-runtime";
import type { Logger } from "@brains/utils/logger";

/**
 * What the pipeline reads, writes, checks and queues through, as its class
 * did through its plugin context: records of any publishable type, the
 * brain's entity action policy, the attachments other packages provide,
 * the job queue, and its queue's runtime state under the namespace the
 * class named.
 *
 * Every read is as stored: what it reads it writes back or sends on, and an
 * ordinary read holds the bytes of the pictures a text shows.
 */
export interface PipelineContext {
  readonly logger: Logger;
  readonly entityService: Pick<
    ServiceEntityReads,
    | "getEntityRaw"
    | "listEntities"
    | "readAsset"
    | "openAsset"
    | "getEntityTypeConfig"
    | "getEntityReadForm"
    | "hasEntityType"
  > &
    Pick<ServiceEntityWrites, "updateEntity">;
  readonly permissions: ServicePermissions;
  readonly attachments: ServiceAttachments;
  readonly jobs: Pick<ServiceClassJobs, "enqueue" | "getActiveJobs">;
  readonly runtimeState: ClassRuntimeState;
  /** What the brain's site calls each type ("Field note" for posts). */
  readonly entityDisplay?:
    Readonly<Record<string, { label?: string | undefined }>> | undefined;
}
