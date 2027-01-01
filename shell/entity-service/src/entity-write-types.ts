import type { StagedAsset } from "@brains/assets";
import type {
  BaseEntity,
  ContentVisibility,
  EntityJobOptions,
  EntityWriteCondition,
  RawContentVisibility,
  UpdateEntityOptions,
  UpdateEntityRequest,
} from "@brains/contracts";
import type { EntityMutationReceiptKey } from "./entity-mutation-receipt";

/**
 * What a placeholder is to be filled from: what the brain writes itself, or
 * what a person gave it, a file or an address.
 */
export type StubSource = "generation" | "upload";

/**
 * A row a quiet rewrite restated: the same entity, its document written in
 * the form its type writes now. What derives from its meaning (a vote, a
 * fold) is not redone; whoever keys such work by content hash moves it
 * from the hash the row had to the one it has.
 */
export interface RestatedEntity {
  entityType: string;
  entityId: string;
  previousHash: string;
  contentHash: string;
}

/** What a quiet rewrite did: the rows it rewrote. */
export interface StoredFormRewrite {
  rewritten: number;
  restated: RestatedEntity[];
}

/** What a startup repair did: the stored rows it changed, and those it could not. */
export interface StoredRecordRepair {
  changed: number;
  skipped: number;
}

/** First committed result wins, even if retries choose a different destination.
 * Receipts survive destination edits, folds and deletion. Transaction retries
 * never replay callbacks; validation can still run in separate attempts.
 * A content conflict does not consume the identity. This is not an author SDK API.
 */
export type ApplyEntityMutationOnceRequest = {
  receipt: EntityMutationReceiptKey;
} & (
  | { operation: "none" }
  | ({
      /** Recorded with the write and handed back by its receipt. */
      followUps?: Record<string, unknown> | undefined;
    } & (
      | { operation: "create"; request: CreateEntityRequest<BaseEntity> }
      | { operation: "update"; request: UpdateEntityRequest<BaseEntity> }
    ))
);

export interface EntityWriteSnapshot {
  entity: BaseEntity;
  revision: string;
}

/**
 * Options for entity creation (extends EntityJobOptions with deduplication)
 */
export interface CreateEntityOptions extends EntityJobOptions {
  /** The runtime allocated an empty placeholder, and what is to fill it. */
  generationStub?: StubSource;
  /** Cancel before the atomic write boundary, not after a mutation commits. */
  signal?: AbortSignal;
  /** Runtime-only guard over the final persisted fields, immediately before writing. */
  beforeWrite?: (entity: Readonly<BaseEntity>) => Promise<void>;
  deduplicateId?: boolean;
  /** Atomic create-if-absent. Cannot deduplicate. */
  conditionalWrite?: EntityWriteCondition;
}

/**
 * Input for adapter-validated direct creation from finalized markdown.
 */
export interface CreateEntityFromMarkdownInput {
  entityType: string;
  id: string;
  markdown: string;
  /** Explicit core visibility. When omitted, markdown frontmatter or the public default applies. */
  visibility?: ContentVisibility;
  /** The people groups the record is kept for. The markdown never names them. */
  groups?: string[];
}

/**
 * Data for storing an embedding for an entity
 */
export interface StoreEmbeddingData {
  entityId: string;
  entityType: string;
  embedding: Float32Array;
  contentHash: string;
}

/**
 * Entity input type for creation - allows partial entities with optional system fields
 * contentHash is excluded because it's computed automatically by the entity service
 */
export type EntityInput<T extends BaseEntity> = Omit<
  T,
  | "id"
  | "created"
  | "updated"
  | "contentHash"
  | "visibility"
  | "groups"
  | "fromBrains"
> & {
  id?: string;
  created?: string;
  updated?: string;
  visibility?: RawContentVisibility;
  /** The people groups the record is kept for; none on a public one. */
  groups?: string[];
  /** The brains whose shared content it was written from, by domain. */
  fromBrains?: string[];
};

export interface CreateEntityRequest<T extends BaseEntity> {
  entity: EntityInput<T>;
  /** Staged bytes published in the same transaction as their entity reference. */
  stagedAsset?: StagedAsset | undefined;
  options?: CreateEntityOptions | undefined;
}

export interface CreateEntityFromMarkdownRequest {
  input: CreateEntityFromMarkdownInput;
  options?: CreateEntityOptions | undefined;
}

/** Native-only atomic same-type, same-visibility update and removal.
 * Both revisions must come from admitted write snapshots. The source is
 * removed only when the destination and both journals commit with it.
 */
export interface FoldEntityRequest<T extends BaseEntity = BaseEntity> {
  source: { entityType: string; id: string; expectedRevision: string };
  targetRevision: string;
  entity: T;
  options?: Omit<
    UpdateEntityOptions,
    "conditionalWrite" | "expectedContentHash"
  >;
}

/** Record another entry a stored file came from. */
export interface AddFileOriginRequest {
  /** The stored image, document or video. */
  file: { entityType: string; id: string };
  /** An entry it came from, beside those it is known to have come from. */
  entry: { entityType: string; id: string };
}

/**
 * Give an entity another id and keep everything else about it: one change,
 * never a delete and a create. The new id must be free.
 */
export interface RenameEntityRequest {
  entityType: string;
  id: string;
  newId: string;
  options?:
    | (Pick<EntityJobOptions, "eventContext" | "persistenceOrigin"> & {
        /** Rename only while the stored entity still has this content hash. */
        expectedContentHash?: string | undefined;
      })
    | undefined;
}

export interface RenameEntityResult {
  renamed: boolean;
  /** Why nothing was renamed: the stored version is not the one named. */
  skipReason?: "content-conflict";
}

export interface DeleteEntityRequest {
  entityType: string;
  id: string;
  options?:
    | (Pick<EntityJobOptions, "eventContext" | "persistenceOrigin"> & {
        /** Delete only while the stored entity still has this content hash; false otherwise. */
        expectedContentHash?: string | undefined;
        /** Only remove this unchanged, expired generation failure. */
        expiredStub?: string;
        /** Explicit manual removal of this verified empty failure, without waiting for expiry. */
        reviewedStub?: string;
        /** Make room for a new attempt: remove it only while this proof that it is an untouched, empty failure holds. */
        replacedStub?: string;
        /** Take back a placeholder whose job was never queued: remove it only while it is untouched and empty. */
        unqueuedStub?: true;
        /** Retire a single unused record only while both reviewed revisions still exist. */
        retireIfUnused?: {
          expectedRevision: string;
          replacementId: string;
          replacementRevision: string;
          /** A review also names the two creation dates it showed. */
          created?: number;
          replacementCreated?: number;
        };
      })
    | undefined;
}

export interface UpsertEntityRequest<T extends BaseEntity> {
  entity: T;
  /** Staged bytes published in the same transaction as their entity reference. */
  stagedAsset?: StagedAsset | undefined;
  /** Conditional upserts never fall through from a raced create to update. */
  options?:
    | (EntityJobOptions &
        Pick<UpdateEntityOptions, "conditionalWrite" | "replaceInstance">)
    | undefined;
}
