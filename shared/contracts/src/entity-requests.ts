import type { StagedAsset } from "@brains/assets";
import { z } from "@brains/utils/zod";
import type { ActorRef } from "./actor-ref";
import type { EntitySharingTarget } from "./auth-access";
import type { BaseEntity } from "./base-entity";
import type { ContentVisibility } from "./content-visibility";

/** A conditional write may depend on other records still being the versions reviewed. */
const reviewedReference: z.ZodType<{
  entityType: string;
  id: string;
  revision: string;
  created: number;
}> = z.strictObject({
  entityType: z.string().min(1),
  id: z.string().min(1),
  revision: z.string().min(1),
  created: z.number().int(),
});

/** null means create only if absent. Revisions are content-based; a review
 * can also pin the creation time to reject a delete and identical recreate. */
export const entityWriteConditionSchema: z.ZodObject<{
  expectedRevision: z.ZodNullable<z.ZodString>;
  expectedCreated: z.ZodOptional<z.ZodNumber>;
  references: z.ZodOptional<z.ZodArray<typeof reviewedReference>>;
}> = z.object({
  expectedRevision: z.string().min(1).nullable(),
  expectedCreated: z.number().int().optional(),
  references: z.array(reviewedReference).max(16).optional(),
});

export type EntityWriteCondition = z.output<typeof entityWriteConditionSchema>;

/**
 * What a write's `content` holds. A `body` is the text under the header,
 * as a read hands it back: it is written as it is, whatever it opens with,
 * and no part of it is read as a header. A `document` is the whole stored
 * file, header and body, as a file sync, an import or a source read
 * (`source: true`) holds it: its header is read as the entity's fields.
 */
export const entityContentFormSchema: z.ZodEnum<{
  body: "body";
  document: "document";
}> = z.enum(["body", "document"]);

export type EntityContentForm = z.output<typeof entityContentFormSchema>;

/** Where a mutation came from, carried on the events it emits. */
export interface EntityMutationEventContext {
  conversationId?: string;
  channelId?: string;
  runId?: string;
  playbookStep?: string;
  toolCallId?: string;
  /** What everyone who reads the conversation's answer may see. */
  userPermissionLevel?: "admin" | "trusted" | "public";
  actor?: ActorRef;
  interfaceType?: string;
}

export type EntityPersistenceOrigin = "ordinary" | "directory-sync";

export interface EntityJobOptions {
  priority?: number;
  maxRetries?: number;
  eventContext?: EntityMutationEventContext;
  /**
   * Identifies authoritative file imports/deletes so they clear, rather than
   * create, an outbound directory-export intent.
   */
  persistenceOrigin?: EntityPersistenceOrigin;
  /**
   * What the written entity's `content` holds: its `body` (the default),
   * never read for a header, or the whole `document`, header and body.
   * A type whose reads hand back its stored document writes that document
   * either way.
   */
  contentForm?: EntityContentForm | undefined;
  /**
   * The write settles the brains the entry was written from: its
   * `fromBrains` is stored as it is, and none clears it. For a file's import
   * and an owner's own decision; any other write only adds to what is stored.
   */
  statesFromBrains?: boolean;
  /**
   * Nothing that was read for this write can be in what it stores: it sets a
   * link, a flag, a status or other bookkeeping, or writes text the brain
   * ships. It then names no brain whose shared content was read around it. A
   * write that stores text or values someone or a model made never says so.
   */
  carriesNoReadContent?: true;
  /**
   * Who wrote the body, when it was not a person. Unset, a person did, or
   * the writer cannot say: a body with text its type has no place for is
   * refused, and the refusal names it. `brain` is for a body the brain made
   * itself, from a model's answer or another system's record: it is fitted to
   * the type, and the text that has no place is left out and logged. A write
   * that passes on what a person wrote never says so.
   */
  bodyWrittenBy?: "brain" | undefined;
  /**
   * The fields its type guards (`guardedFields`) that this write may set,
   * its writer having settled who asks: the named ones, or `all` for an
   * import of the record's own file. Any other is left as stored.
   */
  guardedFields?: readonly string[] | "all" | undefined;
}

/** Options for updating an existing entity. */
export interface UpdateEntityOptions extends EntityJobOptions {
  /** A generation handler is recording a failure, not an ordinary edit or publication. */
  generationFailure?: true;
  /** An import replaced the record at this address, not an in-place edit. */
  replaceInstance?: boolean;
  /** Cancel before the atomic write boundary, not after a mutation commits. */
  signal?: AbortSignal;
  /** Runtime-only guard over the final persisted fields, immediately before writing. */
  beforeWrite?: (entity: Readonly<BaseEntity>) => Promise<void>;
  /**
   * Apply only while the stored entity still has this content hash. The hash
   * of text covers who may see it. That of a stored file covers its bytes, so
   * a write of one that names its hash alone is refused, as a conflict, when
   * it would open the file to more people than may see it now.
   */
  expectedContentHash?: string | undefined;
  /**
   * Who could see the entity when it was read, for a write that settles who
   * may see it. Apply only while that is still so.
   */
  readAudience?: Pick<BaseEntity, "visibility" | "groups"> | undefined;
  /** Atomic full-revision replace. */
  conditionalWrite?: EntityWriteCondition;
}

/**
 * Result of an entity mutation that triggers an embedding job.
 * When skipped is true, no DB write, event, or embedding job was produced.
 */
export interface EntityMutationResult {
  entityId: string;
  jobId: string;
  skipped: boolean;
  skipReason?: "content-conflict" | undefined;
  /** The hash of the content as this write left it stored; none when refused. */
  contentHash?: string | undefined;
}

/**
 * How entities are read. An asset-backed record is read as stored: its
 * content is the asset reference, and its bytes are read separately.
 */
export interface EntityReadOptions {
  /** Cooperative boundary checks, not proof of remote SQL cancellation. */
  signal?: AbortSignal;
}

/**
 * Hand back each record's content as stored: the markdown document, its
 * frontmatter included, as an editor edits it. A declared type's ordinary
 * reads carry its body alone; every other type reads the same either way.
 */
export type SourceReadOption = boolean | undefined;

/** One entity to read, and the visibility its reader may see. */
export interface GetEntityRequest extends EntityReadOptions {
  entityType: string;
  id: string;
  /**
   * Optional visibility scope. Undefined fails closed to "public" — callers
   * with elevated access must opt up explicitly.
   */
  visibilityScope?: ContentVisibility | undefined;
  /**
   * Restricted records kept for the reader's groups, admitted beside the
   * scope while their sharing key is current. Never follows references.
   */
  keptTargets?: readonly EntitySharingTarget[] | undefined;
  /** Only an entity its type counts as published, as for published-only listings. */
  publishedOnly?: boolean | undefined;
  source?: SourceReadOption;
}

export interface UpdateEntityRequest<T extends BaseEntity> {
  entity: T;
  /** Staged bytes published in the same transaction as their entity reference. */
  stagedAsset?: StagedAsset | undefined;
  options?: UpdateEntityOptions | undefined;
}

export type EntitySchema<T> = z.ZodType<T, unknown>;

/**
 * Reading one entity. Without a schema a read returns the registered
 * BaseEntity view; pass the entity schema you own to get a parsed, proven T.
 */
export interface EntityGetter {
  getEntity(request: GetEntityRequest): Promise<BaseEntity | null>;
  getEntity<T extends BaseEntity>(
    request: GetEntityRequest,
    schema: EntitySchema<T>,
  ): Promise<T | null>;
}

/** Updating one existing entity. */
export interface EntityUpdater {
  updateEntity<T extends BaseEntity>(
    request: UpdateEntityRequest<T>,
  ): Promise<EntityMutationResult>;
}
