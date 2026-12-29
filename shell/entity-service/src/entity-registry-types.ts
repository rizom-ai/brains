import type { BaseEntity, EntitySchema } from "@brains/contracts";
import type { z } from "@brains/utils/zod";
import type { DataSource } from "./data-source-types";
import type { EntityAdapter } from "./entity-adapter-types";
import type {
  CreateCheck,
  CreateInterceptor,
  GenerationEnqueuer,
  UploadSaveHandlerRegistration,
} from "./entity-create-types";
import type { EntityGrouping } from "./entity-grouping";
import type { EntityTypeConfig, FreezeRegistry } from "./entity-type-config";
import type { GroupingProjectionTarget } from "./grouping-projection-state";

export type UnknownEntitySchema = EntitySchema<unknown>;
export type FrontmatterSchema = z.ZodObject<z.ZodRawShape>;

/**
 * Called before an entity is persisted (on create or update). Throws to reject
 * the write with an operator-facing error. Use this for cross-entity invariants
 * the per-entity Zod schema cannot express. Includes projection upserts, which
 * validate inside their transaction. Read-only lookups are allowed; mutations
 * and external effects are not.
 */
export type PersistValidator<T extends BaseEntity = BaseEntity> = (
  entity: T,
  context: { operation: "create" | "update" },
) => Promise<void>;

/** A single document owner refreshes in-memory grouping contracts before use. */
export interface EntityGroupingSource {
  readonly entityType: string;
  /** Read-only with respect to persistence: never mutate entities or reproject. */
  ensureCurrent(options?: { afterWrite?: boolean }): Promise<void>;
}

/**
 * Entity service interface for managing brain entities
 */
export interface IEntitiesNamespace {
  registerGroupingSource(source: EntityGroupingSource): void;
  ensureGroupingsCurrent(): Promise<void>;
  /** Preflight a complete replacement set without modifying active schemas. */
  validateGroupings(groupings: readonly EntityGrouping[]): void;
  /** Atomically replace declarations; observers may recheck retained fields. */
  replaceGroupings(
    groupings: readonly EntityGrouping[],
    options?: { reprojectExisting?: boolean },
  ): void;
  registerGrouping(grouping: EntityGrouping): void;
  getGroupings(): EntityGrouping[];
  /** Whether this type participates in any declared grouping. */
  isGroupingContributor(type: string): boolean;
  /** Register a new entity type with schema and adapter */
  register<TEntity extends BaseEntity>(
    entityType: string,
    schema: EntitySchema<TEntity>,
    adapter: EntityAdapter<TEntity>,
    config?: EntityTypeConfig,
  ): void;

  /**
   * Get the adapter for an entity type.
   *
   * Returns the structural `EntityAdapter<BaseEntity>` view — namespace
   * consumers don't narrow by entity type. For typed access tied to a
   * specific `TEntity`, use the underlying `EntityRegistry.getAdapter<T>`
   * directly (see `entity-serializer.ts`).
   */
  getAdapter(entityType: string): EntityAdapter<BaseEntity> | undefined;

  /** Extend an adapter's frontmatterSchema with additional fields */
  extendFrontmatterSchema(
    type: string,
    extension: z.ZodObject<z.ZodRawShape>,
  ): void;

  /** Get effective frontmatter schema (base + extensions) for an entity type */
  getEffectiveFrontmatterSchema(
    type: string,
  ): z.ZodObject<z.ZodRawShape> | undefined;

  /** Update an existing entity */
  update<TEntity extends BaseEntity>(
    entity: TEntity,
  ): Promise<{ entityId: string; jobId: string }>;

  /** Register a data source for dynamic content */
  registerDataSource(dataSource: DataSource): void;

  /** Register plugin-owned validation that runs before create/update persistence. */
  registerPersistValidator(
    entityType: string,
    validator: PersistValidator,
  ): void;

  /** Register a create interceptor for this plugin's entity type */
  registerCreateInterceptor(
    entityType: string,
    interceptor: CreateInterceptor,
  ): void;

  /** Register the check a create of this plugin's entity type passes before it is confirmed */
  registerCreateCheck(entityType: string, check: CreateCheck): void;

  /**
   * Register how system_generate queues this plugin's entity type's
   * generation, so the job carries the caller's authority.
   */
  registerGenerationEnqueuer(
    entityType: string,
    enqueuer: GenerationEnqueuer,
  ): void;

  /** Register a raw-upload durable save handler for this plugin's entity type */
  registerUploadSaveHandler(registration: UploadSaveHandlerRegistration): void;

  /** Look up the registered upload-save handler claiming a media type */
  getUploadSaveHandler(
    mediaType: string,
  ): UploadSaveHandlerRegistration | undefined;
}

/**
 * Entity Registry interface for managing entity types and their schemas/adapters
 */
export interface EntityRegistry extends FreezeRegistry {
  registerEntityType<
    TEntity extends BaseEntity<TMetadata>,
    TMetadata extends Record<string, unknown> = Record<string, unknown>,
  >(
    type: string,
    schema: UnknownEntitySchema,
    adapter: EntityAdapter<TEntity, TMetadata>,
    config?: EntityTypeConfig,
  ): void;

  /** Remove an entity type after failed plugin registration or shell teardown. */
  unregisterEntityType(type: string): void;

  getSchema(type: string): UnknownEntitySchema;

  getAdapter(type: string): EntityAdapter<BaseEntity>;

  hasEntityType(type: string): boolean;

  validateEntity(type: string, entity: unknown): BaseEntity;

  getAllEntityTypes(): string[];

  /** Get configuration for a specific entity type */
  getEntityTypeConfig(type: string): EntityTypeConfig;

  /** Get weight map for all registered entity types with non-default weights */
  getWeightMap(): Record<string, number>;
  /** Each contained type with the type it is contained in. */
  getContainment(): ReadonlyMap<string, string>;

  registerCreateInterceptor(type: string, interceptor: CreateInterceptor): void;

  getCreateInterceptor(type: string): CreateInterceptor | undefined;

  registerCreateCheck(type: string, check: CreateCheck): void;

  getCreateCheck(type: string): CreateCheck | undefined;

  registerGenerationEnqueuer(type: string, enqueuer: GenerationEnqueuer): void;

  getGenerationEnqueuer(type: string): GenerationEnqueuer | undefined;

  registerUploadSaveHandler(registration: UploadSaveHandlerRegistration): void;

  getUploadSaveHandler(
    mediaType: string,
  ): UploadSaveHandlerRegistration | undefined;

  registerPersistValidator(type: string, validator: PersistValidator): void;

  getPersistValidator(type: string): PersistValidator | undefined;

  /**
   * Extend an adapter's frontmatterSchema with additional fields.
   * Used by plugins to add domain-specific fields (e.g., professional-site adds tagline to profile).
   * Extensions are merged into the effective schema returned by getEffectiveFrontmatterSchema().
   */
  extendFrontmatterSchema(
    type: string,
    extension: z.ZodObject<z.ZodRawShape>,
  ): void;

  registerGroupingSource(source: EntityGroupingSource): void;
  /** Capture preparation state; invoke the guard inside the write transaction. */
  captureGroupingWriteGuard(entityType: string): () => Promise<void>;
  getGroupingSourceType(): string | undefined;
  getPendingGroupingProjections(): GroupingProjectionTarget[];
  completeGroupingProjections(
    targets: readonly GroupingProjectionTarget[],
  ): void;
  /** The source's own entity reads skip refresh to avoid recursion. */
  ensureGroupingsCurrent(
    entityType?: string,
    options?: { afterWrite?: boolean },
  ): Promise<void>;
  /** Preflight a complete replacement set without modifying active schemas. */
  validateGroupings(groupings: readonly EntityGrouping[]): void;
  /** Atomically replace declarations; observers may recheck retained fields. */
  replaceGroupings(
    groupings: readonly EntityGrouping[],
    options?: { reprojectExisting?: boolean },
  ): void;
  registerGrouping(grouping: EntityGrouping): void;
  getGrouping(key: string): EntityGrouping;
  getGroupings(): EntityGrouping[];
  projectMetadata(
    type: string,
    content: string,
    metadata: Record<string, unknown>,
  ): Record<string, unknown>;
  /** Bootstrap projection: an invalid stored value is omitted, never fatal. */
  projectStoredMetadata(
    type: string,
    content: string,
    metadata: Record<string, unknown>,
  ): Record<string, unknown>;
  groupingFields(type: string): string[];
  isGroupingContributor(type: string): boolean;

  /** Registered extension contracts, including their refinements. */
  getFrontmatterExtensions(type: string): readonly FrontmatterSchema[];

  /**
   * Get the effective frontmatter schema for an entity type,
   * with all registered extensions merged in.
   * Returns undefined if the adapter has no frontmatterSchema.
   */
  getEffectiveFrontmatterSchema(
    type: string,
  ): z.ZodObject<z.ZodRawShape> | undefined;

  /**
   * The fields of an entity type's effective frontmatter that callers may
   * set through the brain's create and update tools, typed as the
   * frontmatter types them: every field but those a schema marks as the
   * brain's own record, `studioWidget: "provenance"` or `"hidden"`, the
   * marks by which Studio shows a field read-only or leaves it off its
   * form. Undefined when the type has no frontmatter.
   */
  getEditableFieldsSchema(type: string): z.ZodObject<z.ZodRawShape> | undefined;

  /**
   * The fields a caller may state when creating an entity of this type: its
   * editable fields and those its adapter takes only on create.
   */
  getCreateFieldsSchema(type: string): z.ZodObject<z.ZodRawShape> | undefined;
}
