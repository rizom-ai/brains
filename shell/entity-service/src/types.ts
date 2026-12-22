import type { BroadcastBus } from "@brains/messaging-service";
import { z } from "@brains/utils/zod";
export type {
  BulkMutationInput,
  DurableBulkMutationChildInput,
  DurableBulkMutationRootInput,
  ProjectionBatchOwnedJob,
  ProjectionBatchRecoveryResult,
  ProjectionBatchRootReader,
  SettleDurableBulkMutationChildInput,
} from "./projection-batch-contracts";
export type {
  AcknowledgeEntityExportsRequest,
  EntityExportAcknowledgement,
  EntityExportIntent,
} from "./entity-export-types";
export type {
  EntityJobOptions,
  EntityMutationEventContext,
  EntityMutationResult,
  EntityPersistenceOrigin,
  EntityReadOptions,
  EntityGetter,
  EntityUpdater,
  EntitySchema,
  GetEntityRequest,
  SourceReadOption,
  UpdateEntityOptions,
  UpdateEntityRequest,
} from "@brains/contracts";

// The entity service's contracts, by concept. Each lives in its own module;
// this one exports every name, as it always has.
export type * from "./entity-adapter-types";
export * from "./entity-create-types";
export type * from "./entity-read-types";
export type * from "./entity-write-types";
export type * from "./entity-type-config";
export type * from "./data-source-types";
export type * from "./entity-service-types";
export type * from "./entity-registry-types";

/**
 * Entity type for unstructured notes (the "note" entity type).
 * Used as a sentinel for the default catch-all markdown file shape —
 * no typed frontmatter schema required, content is the entire file body.
 */
export const NOTE_ENTITY_TYPE = "note";

/**
 * Embedding job data - minimal data for job queue
 * Content is NOT stored to avoid large base64 data in job queue
 * (which would end up in dashboard hydration props JSON)
 * Handler fetches fresh content from entity when processing
 */
export interface EmbeddingJobData {
  id: string;
  entityType: string;
  /** Hash of content at job creation time - for staleness detection */
  contentHash: string;
  operation: "create" | "update";
  /** Queued by a quiet rewrite: the row was restated, not changed in meaning. */
  restated?: true | undefined;
}

export type {
  EntityMutationAdmission,
  EntityMutationAdmissionTarget,
} from "./mutation-admission";

export {
  canonicalContentVisibilitySchema,
  contentVisibilitySchema,
  normalizeContentVisibility,
  getVisibleContentVisibilities,
  isVisibleWithinScope,
  narrowerVisibilityScope,
  permissionToVisibilityScope,
  canWriteVisibility,
} from "@brains/contracts";
export {
  baseEntityParserSchema,
  baseEntitySchema,
  type BaseEntity,
  type ContentVisibility,
  type RawContentVisibility,
} from "@brains/contracts";

/** Shared empty frontmatter schema for entity types with no typed frontmatter. */
export const emptyFrontmatterSchema: z.ZodObject<Record<string, never>> =
  z.object({});

/**
 * The part of the message bus entity-service uses: it broadcasts its
 * lifecycle events on their typed channels, as `broadcastChannel` sends them.
 */
export type EntityEventBus = BroadcastBus;

/**
 * Database configuration for entity service
 */
export type { DbConfig as EntityDbConfig } from "@brains/contracts";
