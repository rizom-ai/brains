import { isEntityTypeName } from "@brains/utils/entry-address";
import type { ReferenceFreeze } from "./entity-type-config";
import { nestedHeaderKeys } from "./flat-header";
import { hasTranslatableFields } from "@brains/utils/translatable";
import {
  GroupingProjectionState,
  type GroupingProjectionTarget,
} from "./grouping-projection-state";
import type { Logger } from "@brains/utils/logger";
import { entityGroupsSchema, fromBrainsSchema } from "@brains/contracts";
import { isPlainRecord } from "@brains/utils/predicates";
import { EntityValidationError } from "./errors";
import { decodeEntityIdPath } from "./entity-id-path";
import { entityTypeClassificationSchema } from "./entity-type-classification";
import { isGroupingContributor } from "./grouping-eligibility";
import { baseEntitySchema, contentVisibilitySchema } from "./types";
import {
  projectFrontmatterExtensions,
  type InvalidFieldPolicy,
  unwrittenFields,
} from "./frontmatter-extensions";
import { z } from "@brains/utils/zod";
import { editableFieldsOf } from "./editable-fields";
import {
  getArrayElement,
  getObjectShape,
  haveSameStringListContract,
  readEnumValues,
  readLiteralValue,
  unwrapField,
} from "@brains/utils/zod-introspect";
import { parseMarkdownWithFrontmatter } from "./frontmatter";
import {
  entityGroupingSchema,
  GROUPING_RESERVED_FIELDS,
  type EntityGrouping,
} from "./entity-grouping";
import type {
  BaseEntity,
  CreateCheck,
  GenerationEnqueuer,
  CreateInterceptor,
  UploadSaveHandlerRegistration,
  EntityAdapter,
  EntityGroupingSource,
  EntityRegistry as IEntityRegistry,
  EntityTypeConfig,
  PersistValidator,
  FrontmatterSchema,
  UnknownEntitySchema,
} from "./types";

/** Registry for entity types. */
export class EntityRegistry implements IEntityRegistry {
  private readonly referenceFreezes = new Map<string, ReferenceFreeze>();
  private entitySchemas = new Map<string, UnknownEntitySchema>();
  private entityAdapters = new Map<string, EntityAdapter<BaseEntity>>();
  private entityConfigs = new Map<string, EntityTypeConfig>();
  private createInterceptors = new Map<string, CreateInterceptor>();
  private createChecks = new Map<string, CreateCheck>();
  private generationEnqueuers = new Map<string, GenerationEnqueuer>();
  private uploadSaveHandlers: UploadSaveHandlerRegistration[] = [];
  private persistValidators = new Map<string, PersistValidator>();
  private frontmatterExtensions = new Map<string, FrontmatterSchema[]>();
  /** Whether each type's effective schema marks a translatable field. */
  private translatableTypes = new Map<string, boolean>();
  /** Replaced with the grouping set; never owned by extendFrontmatterSchema. */
  private groupingExtensions = new Map<string, FrontmatterSchema[]>();
  private logger: Logger;
  private groupings = new Map<string, EntityGrouping>();
  private groupingSource: EntityGroupingSource | undefined;
  private readonly groupingProjections = new GroupingProjectionState();
  private groupingRevision = 0;

  public static createFresh(logger: Logger): EntityRegistry {
    return new EntityRegistry(logger);
  }

  private constructor(logger: Logger) {
    this.logger = logger;
  }

  /**
   * Register a new entity type with its schema and adapter
   */
  registerEntityType<
    TEntity extends BaseEntity<TMetadata>,
    TMetadata extends Record<string, unknown> = Record<string, unknown>,
  >(
    type: string,
    schema: UnknownEntitySchema,
    adapter: EntityAdapter<TEntity, TMetadata>,
    config?: EntityTypeConfig,
  ): void {
    this.logger.debug(`Registering entity type: ${type}`);

    // A type is named in addresses beside a brain's domain: it never holds
    // a dot, an `@` or a slash, so the two are never confused.
    if (!isEntityTypeName(type)) {
      throw new Error(
        `Entity type registration failed for ${type}: a type name is lowercase letters, digits and dashes, starting with a letter`,
      );
    }

    // Check for duplicate registration
    if (this.entitySchemas.has(type)) {
      throw new Error(
        `Entity type registration failed for ${type}: Entity type is already registered`,
      );
    }

    // Validate before mutating registration state; callers cannot alter the role later.
    const classification = entityTypeClassificationSchema.parse(
      config?.classification,
    );
    const container = config?.containedIn;
    if (container !== undefined) {
      if (!this.entitySchemas.has(container)) {
        throw new Error(
          `Entity type registration failed for ${type}: container type ${container} is not registered`,
        );
      }
      const sibling = [...this.entityConfigs].find(
        ([, other]) => other.containedIn === container,
      )?.[0];
      if (sibling !== undefined) {
        throw new Error(
          `Entity type registration failed for ${type}: ${container} already contains ${sibling}; a path inside a container must name one type`,
        );
      }
      if (this.entityConfigs.get(container)?.containedIn !== undefined) {
        throw new Error(
          `Entity type registration failed for ${type}: ${container} is itself contained; containment is one level`,
        );
      }
    }

    const declared = declaredMetadataKeys(schema);
    const stillDeclared = unwrittenFields(config ?? {}).find((field) =>
      declared.has(field),
    );
    if (stillDeclared !== undefined) {
      throw new Error(
        `Entity type registration failed: ${type} retires ${stillDeclared}, which its metadata schema still declares`,
      );
    }

    const undeclaredDate = config?.dates?.find(
      ({ field }) => declared.size > 0 && !declared.has(field),
    );
    if (undeclaredDate !== undefined) {
      throw new Error(
        `Entity type registration failed: ${type} declares the date ${undeclaredDate.field}, which its metadata schema does not`,
      );
    }

    const stepField = config?.nextStep?.field;
    if (
      stepField !== undefined &&
      declared.size > 0 &&
      !declared.has(stepField)
    ) {
      throw new Error(
        `Entity type registration failed: ${type} declares the next step ${stepField}, which its metadata schema does not`,
      );
    }

    // A markdown file's header is flat; a YAML file's may nest.
    if (
      config?.storage !== "yaml" &&
      adapter.frontmatterSchema &&
      adapter.headerWrittenByCodec !== true
    ) {
      refuseNestedHeader(type, adapter.frontmatterSchema);
    }

    // Register schema, adapter, and config
    this.entitySchemas.set(type, schema);
    this.entityAdapters.set(type, adapter);
    this.entityConfigs.set(type, { ...config, classification });
    if (config?.freezesReferences)
      this.referenceFreezes.set(type, config.freezesReferences);
    else this.referenceFreezes.delete(type);
    this.translatableTypes.delete(type);

    this.logger.debug(`Registered entity type: ${type}`);
  }

  unregisterEntityType(type: string): void {
    if (this.groupingSource?.entityType === type) {
      this.groupingSource = undefined;
      this.replaceGroupings([]);
    }
    this.entitySchemas.delete(type);
    this.entityAdapters.delete(type);
    this.entityConfigs.delete(type);
    this.referenceFreezes.delete(type);
    this.createInterceptors.delete(type);
    this.createChecks.delete(type);
    this.generationEnqueuers.delete(type);
    this.persistValidators.delete(type);
    this.frontmatterExtensions.delete(type);
    this.translatableTypes.delete(type);
    this.groupingExtensions.delete(type);
    this.uploadSaveHandlers = this.uploadSaveHandlers.filter(
      (registration) => registration.entityType !== type,
    );
    this.logger.debug(`Unregistered entity type: ${type}`);
  }

  getReferenceFreezes(): ReadonlyMap<string, ReferenceFreeze> {
    return this.referenceFreezes;
  }

  /** Each contained type with the type it is contained in. */
  getContainment(): ReadonlyMap<string, string> {
    return new Map(
      [...this.entityConfigs].flatMap(([type, config]) =>
        config.containedIn === undefined ? [] : [[type, config.containedIn]],
      ),
    );
  }

  /**
   * Get schema for a specific entity type
   */
  getSchema(type: string): UnknownEntitySchema {
    const schema = this.entitySchemas.get(type);
    if (!schema) {
      throw new Error(`Unknown entity type ${type}: no schema registered`);
    }
    return schema;
  }

  /**
   * Get adapter for a specific entity type.
   * If frontmatter extensions have been registered, returns a wrapper with the effective merged schema.
   */
  getAdapter(type: string): EntityAdapter<BaseEntity> {
    const adapter = this.entityAdapters.get(type);
    if (!adapter) {
      throw new Error(`Unknown entity type ${type}: no adapter registered`);
    }

    const effectiveSchema = this.mergeExtensions(
      type,
      adapter.frontmatterSchema,
    );
    if (!effectiveSchema || effectiveSchema === adapter.frontmatterSchema) {
      return adapter;
    }

    // Delegate to the adapter, overriding only frontmatterSchema.
    const wrapped: EntityAdapter<BaseEntity> = Object.create(adapter);
    Object.defineProperty(wrapped, "frontmatterSchema", {
      value: effectiveSchema,
      enumerable: true,
    });
    return wrapped;
  }

  /**
   * Check if an entity type is registered
   */
  hasEntityType(type: string): boolean {
    return this.entitySchemas.has(type) && this.entityAdapters.has(type);
  }

  /**
   * Validate entity against its schema
   */
  validateEntity(type: string, entity: unknown): BaseEntity {
    const schema = this.getSchema(type);
    const parsed = schema.parse(this.normalizePolicyFields(entity, type));
    const base = baseEntitySchema.parse(parsed);
    this.assertContainmentShape(type, base.id);
    const parsedFields =
      parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
        ? Object.fromEntries(Object.entries(parsed))
        : {};
    const groups = this.namedGroups(entity);
    const fromBrains = isPlainRecord(entity)
      ? fromBrainsSchema.optional().parse(entity["fromBrains"])
      : undefined;
    return {
      ...parsedFields,
      ...(groups && { groups }),
      ...(fromBrains && { fromBrains }),
      id: base.id,
      entityType: base.entityType,
      content: base.content,
      created: base.created,
      updated: base.updated,
      visibility: base.visibility,
      metadata: this.projectMetadata(type, base.content, base.metadata),
      contentHash: base.contentHash,
    };
  }

  /**
   * A container's ids are flat, so its contents can live beneath it; a
   * contained entity's id starts with its container's, then its own path.
   */
  private assertContainmentShape(type: string, id: string): void {
    const segments = decodeEntityIdPath(id);
    const container = this.entityConfigs.get(type)?.containedIn;
    if (container !== undefined && segments.length < 2) {
      throw new EntityValidationError(
        type,
        new Error(
          `${id} needs its ${container} container's id as the first segment of its id`,
        ),
      );
    }
    const isContainer = [...this.entityConfigs.values()].some(
      (config) => config.containedIn === type,
    );
    if (isContainer && segments.length > 1) {
      throw new EntityValidationError(
        type,
        new Error(`${id} contains other entities, so its id must be flat`),
      );
    }
  }

  /** The people groups a write names, or undefined when it names none. */
  private namedGroups(entity: unknown): string[] | undefined {
    return isPlainRecord(entity)
      ? entityGroupsSchema.optional().parse(entity["groups"])
      : undefined;
  }

  private normalizePolicyFields(entity: unknown, type: string): unknown {
    if (
      entity === null ||
      typeof entity !== "object" ||
      Array.isArray(entity)
    ) {
      return entity;
    }

    const normalized = Object.fromEntries(Object.entries(entity));
    normalized["visibility"] = contentVisibilitySchema.parse(
      normalized["visibility"],
    );
    // Read apart from the type's own schema, which need not know the fields.
    delete normalized["groups"];
    delete normalized["fromBrains"];
    const metadata = normalized["metadata"];
    const ownerMetadata = getObjectShape(
      unwrapField(getObjectShape(this.getSchema(type))?.["metadata"]).inner,
    );
    if (
      ownerMetadata &&
      metadata &&
      typeof metadata === "object" &&
      !Array.isArray(metadata)
    ) {
      const owned = Object.fromEntries(Object.entries(metadata));
      for (const extension of this.getFrontmatterExtensions(type)) {
        for (const key of Object.keys(extension.shape)) {
          if (!Object.hasOwn(ownerMetadata, key)) delete owned[key];
        }
      }
      normalized["metadata"] = owned;
    }
    return normalized;
  }

  /**
   * Get all registered entity types
   */
  getAllEntityTypes(): string[] {
    return Array.from(this.entitySchemas.keys());
  }

  /**
   * Get configuration for a specific entity type
   */
  getEntityTypeConfig(type: string): EntityTypeConfig {
    const config = this.entityConfigs.get(type);
    if (!config) return {};
    return this.isTranslatable(type)
      ? { ...config, translatable: true }
      : { ...config };
  }

  private isTranslatable(type: string): boolean {
    const known = this.translatableTypes.get(type);
    if (known !== undefined) return known;
    const translatable = hasTranslatableFields(
      this.getEffectiveFrontmatterSchema(type),
    );
    this.translatableTypes.set(type, translatable);
    return translatable;
  }

  /**
   * Get weight map for all registered entity types with non-default weights
   */
  getWeightMap(): Record<string, number> {
    const weightMap: Record<string, number> = {};
    for (const [type, config] of this.entityConfigs) {
      if (config.weight !== undefined) {
        weightMap[type] = config.weight;
      }
    }
    return weightMap;
  }

  registerCreateInterceptor(
    type: string,
    interceptor: CreateInterceptor,
  ): void {
    this.createInterceptors.set(type, interceptor);
  }

  getCreateInterceptor(type: string): CreateInterceptor | undefined {
    return this.createInterceptors.get(type);
  }

  registerCreateCheck(type: string, check: CreateCheck): void {
    this.createChecks.set(type, check);
  }

  getCreateCheck(type: string): CreateCheck | undefined {
    return this.createChecks.get(type);
  }

  registerGenerationEnqueuer(type: string, enqueuer: GenerationEnqueuer): void {
    this.generationEnqueuers.set(type, enqueuer);
  }

  getGenerationEnqueuer(type: string): GenerationEnqueuer | undefined {
    return this.generationEnqueuers.get(type);
  }

  registerUploadSaveHandler(registration: UploadSaveHandlerRegistration): void {
    this.uploadSaveHandlers = [
      ...this.uploadSaveHandlers.filter(
        (existing) => existing.entityType !== registration.entityType,
      ),
      registration,
    ];
  }

  getUploadSaveHandler(
    mediaType: string,
  ): UploadSaveHandlerRegistration | undefined {
    return this.uploadSaveHandlers.find((registration) =>
      registration.mediaTypes.some((pattern) =>
        pattern.endsWith("/*")
          ? mediaType.startsWith(`${pattern.slice(0, -1)}`)
          : mediaType === pattern,
      ),
    );
  }

  registerPersistValidator(type: string, validator: PersistValidator): void {
    const existing = this.persistValidators.get(type);
    this.persistValidators.set(
      type,
      existing
        ? async (entity, context): Promise<void> => {
            await existing(entity, context);
            await validator(entity, context);
          }
        : validator,
    );
  }

  getPersistValidator(type: string): PersistValidator | undefined {
    return this.persistValidators.get(type);
  }

  /**
   * Extend an adapter's frontmatterSchema with additional fields.
   * Extensions are merged into the effective schema returned by getEffectiveFrontmatterSchema().
   */
  extendFrontmatterSchema(type: string, extension: FrontmatterSchema): void {
    const adapter = this.entityAdapters.get(type);
    if (!adapter) {
      throw new Error(
        `Cannot extend frontmatter schema for ${type}: entity type is not registered`,
      );
    }
    if (!adapter.frontmatterSchema) {
      throw new Error(
        `Cannot extend frontmatter schema for ${type}: adapter has no frontmatterSchema`,
      );
    }

    for (const grouping of this.groupings.values()) {
      if (
        grouping.types.includes(type) &&
        Object.hasOwn(extension.shape, grouping.field) &&
        extension.shape[grouping.field] !==
          this.getEffectiveFrontmatterSchema(type)?.shape[grouping.field]
      ) {
        throw new Error(
          `Cannot replace registered grouping field ${type}.${grouping.field}`,
        );
      }
    }
    if (this.entityConfigs.get(type)?.storage !== "yaml") {
      refuseNestedHeader(type, extension);
    }
    const existing = this.frontmatterExtensions.get(type) ?? [];
    existing.push(extension);
    this.frontmatterExtensions.set(type, existing);
    this.translatableTypes.delete(type);

    this.logger.debug(`Extended frontmatter schema for entity type: ${type}`);
  }

  registerGroupingSource(source: EntityGroupingSource): void {
    if (this.groupingSource)
      throw new Error("A grouping source is already registered");
    if (!this.hasEntityType(source.entityType))
      throw new Error("Grouping source entity type is not registered");
    this.groupingSource = source;
  }

  /** Invoke the returned guard inside the existing write transaction. */
  captureGroupingWriteGuard(entityType: string): () => Promise<void> {
    const revision = this.groupingRevision;
    return async (): Promise<void> => {
      await this.ensureGroupingsCurrent();
      if (revision !== this.groupingRevision)
        throw new EntityValidationError(
          entityType,
          new z.ZodError([
            {
              code: "custom",
              path: [],
              message:
                "Grouping definitions changed while saving. Review the current rules and try again.",
            },
          ]),
          "persist",
        );
    };
  }

  getGroupingSourceType(): string | undefined {
    return this.groupingSource?.entityType;
  }

  getPendingGroupingProjections(): GroupingProjectionTarget[] {
    return this.groupingProjections.pending();
  }

  completeGroupingProjections(
    targets: readonly GroupingProjectionTarget[],
  ): void {
    this.groupingProjections.complete(targets);
  }

  async ensureGroupingsCurrent(
    entityType?: string,
    options?: { afterWrite?: boolean },
  ): Promise<void> {
    const source = this.groupingSource;
    if (source && source.entityType !== entityType)
      await source.ensureCurrent(options);
  }

  /** Validate a complete replacement set without changing the active schemas. */
  validateGroupings(groupings: readonly EntityGrouping[]): void {
    this.stageGroupings(groupings);
  }

  /** Swap declarations and their fields only after the entire set validates. */
  replaceGroupings(
    groupings: readonly EntityGrouping[],
    options?: { reprojectExisting?: boolean },
  ): void {
    const staged = this.stageGroupings(groupings);
    this.groupings = staged.groupings;
    this.groupingExtensions = staged.groupingExtensions;
    this.groupingRevision++;
    this.groupingProjections.replace(
      this.groupings.values(),
      options?.reprojectExisting,
    );
  }

  private stageGroupings(groupings: readonly EntityGrouping[]): EntityRegistry {
    const staged = new EntityRegistry(this.logger.child("GroupingValidation"));
    staged.entitySchemas = this.entitySchemas;
    staged.entityAdapters = this.entityAdapters;
    staged.entityConfigs = this.entityConfigs;
    staged.frontmatterExtensions = new Map(
      [...this.frontmatterExtensions].map(([type, schemas]) => [
        type,
        [...schemas],
      ]),
    );
    // Only permanent plugin extensions participate in the next set's base.
    // Reusing old grouping extensions would keep removed fields alive.
    for (const grouping of groupings) staged.registerGrouping(grouping);
    return staged;
  }

  registerGrouping(input: EntityGrouping): void {
    if (this.groupingSource)
      throw new Error(
        "Groupings are owned by a registered source; static declarations are not allowed",
      );
    const grouping = entityGroupingSchema.parse(input);
    if (this.groupings.has(grouping.key))
      throw new Error(`Duplicate entity grouping: ${grouping.key}`);
    if (GROUPING_RESERVED_FIELDS.has(grouping.field))
      throw new Error("Grouping field is reserved");
    const additions: string[] = [];
    // Validate every contributor before applying any schema extension.
    for (const type of grouping.types) {
      const schema = this.getEffectiveFrontmatterSchema(type);
      if (
        !this.hasEntityType(type) ||
        !schema ||
        !isGroupingContributor(
          this.entityAdapters.get(type),
          this.getEntityTypeConfig(type),
        )
      ) {
        throw new Error(
          `Grouping requires an eligible content entity type: ${type}`,
        );
      }
      const field = schema.shape[grouping.field];
      const ownerField =
        this.entityAdapters.get(type)?.frontmatterSchema?.shape[grouping.field];
      if (ownerField && ownerField !== field) {
        throw new Error(
          `Grouping field overrides an owner contract: ${type}.${grouping.field}`,
        );
      }
      const metadataField = getObjectShape(
        unwrapField(getObjectShape(this.getSchema(type))?.["metadata"]).inner,
      )?.[grouping.field];
      if (!field) {
        if (metadataField)
          throw new Error(
            `Grouping conflicts with metadata field ${type}.${grouping.field}`,
          );
        additions.push(type);
        continue;
      }
      const element = getArrayElement(unwrapField(field).inner);
      const inner = unwrapField(element).inner;
      if (
        element !== inner ||
        (!(inner instanceof z.ZodString) &&
          !readEnumValues(inner) &&
          typeof readLiteralValue(inner) !== "string")
      ) {
        throw new Error(
          `Grouping field must be a string list: ${type}.${grouping.field}`,
        );
      }
      // Reuse independently declared shapes only when runtime checks also
      // match. JSON Schema alone cannot prove refinement/transform equality.
      if (metadataField && !haveSameStringListContract(metadataField, field)) {
        throw new Error(
          `Cannot establish a shared frontmatter/metadata contract for ${type}.${grouping.field}`,
        );
      }
    }
    for (const type of additions) {
      const extensions = this.groupingExtensions.get(type) ?? [];
      extensions.push(
        z.object({ [grouping.field]: z.array(z.string()).optional() }),
      );
      this.groupingExtensions.set(type, extensions);
    }
    this.groupings.set(grouping.key, grouping);
    this.groupingRevision++;
    this.groupingProjections.replace(this.groupings.values());
  }

  getGrouping(key: string): EntityGrouping {
    const grouping = this.groupings.get(key);
    if (!grouping) throw new Error("Unknown entity grouping");
    return { ...grouping, types: [...grouping.types] };
  }

  getGroupings(): EntityGrouping[] {
    return [...this.groupings.keys()].map((key) => this.getGrouping(key));
  }

  /** Write path: a submitted membership value that fails its own schema is an error. */
  projectMetadata(
    type: string,
    content: string,
    metadata: Record<string, unknown>,
  ): Record<string, unknown> {
    return this.projectRegisteredFields(type, content, metadata, "reject");
  }

  /**
   * Bootstrap path over already-stored content: an invalid registered value is
   * omitted from the projection and left untouched in source, never fatal.
   */
  projectStoredMetadata(
    type: string,
    content: string,
    metadata: Record<string, unknown>,
  ): Record<string, unknown> {
    return this.projectRegisteredFields(type, content, metadata, "omit");
  }

  groupingFields(type: string): string[] {
    return [
      ...new Set(
        [...this.groupings.values()]
          .filter((grouping) => grouping.types.includes(type))
          .map((grouping) => grouping.field),
      ),
    ];
  }

  isGroupingContributor(type: string): boolean {
    for (const grouping of this.groupings.values())
      if (grouping.types.includes(type)) return true;
    return false;
  }

  /**
   * Each registered field is validated against its own schema entry. A sibling
   * the entity owner rejects belongs to owner validation; it must not decide
   * whether this entity is a member of a collection.
   */
  private projectRegisteredFields(
    type: string,
    content: string,
    metadata: Record<string, unknown>,
    invalid: InvalidFieldPolicy,
  ): Record<string, unknown> {
    // One stateless parse feeds both projections without retaining documents.
    const source = parseMarkdownWithFrontmatter(
      content,
      z.record(z.string(), z.unknown()),
      { cache: invalid === "omit" ? false : true },
    ).metadata;
    const projected = projectFrontmatterExtensions(
      source,
      metadata,
      this.getFrontmatterExtensions(type),
      invalid,
    );
    const fields = this.groupingFields(type);
    if (fields.length === 0) return projected;
    const schema = this.getEffectiveFrontmatterSchema(type);
    if (!schema)
      throw new Error("Grouping contributor lost its frontmatter schema");
    const result = { ...projected };
    for (const field of fields) {
      delete result[field];
      const fieldSchema = schema.shape[field];
      if (!fieldSchema || !Object.hasOwn(source, field)) continue;
      const parsed = z.safeParse(fieldSchema, source[field]);
      if (!parsed.success) {
        if (invalid === "reject") throw parsed.error;
        continue;
      }
      if (parsed.data !== undefined) result[field] = parsed.data;
    }
    return result;
  }

  getFrontmatterExtensions(type: string): readonly FrontmatterSchema[] {
    return [
      ...(this.frontmatterExtensions.get(type) ?? []),
      ...(this.groupingExtensions.get(type) ?? []),
    ];
  }

  /**
   * Get the effective frontmatter schema for an entity type,
   * with all registered extensions merged in.
   * Returns undefined if the adapter has no frontmatterSchema.
   */
  getEffectiveFrontmatterSchema(type: string): FrontmatterSchema | undefined {
    const adapter = this.entityAdapters.get(type);
    return this.mergeExtensions(type, adapter?.frontmatterSchema);
  }

  /**
   * The fields of an entity type's effective frontmatter that callers may
   * set, typed as the frontmatter types them: all but the brain's own
   * record, which a schema marks as Studio's provenance or hidden fields.
   */
  getEditableFieldsSchema(type: string): FrontmatterSchema | undefined {
    const effective = this.getEffectiveFrontmatterSchema(type);
    if (effective) return editableFieldsOf(effective);
    // A type without frontmatter, such as a stored file, keeps what callers
    // set in its metadata.
    const entitySchema = this.entitySchemas.get(type);
    const metadata =
      entitySchema instanceof z.ZodObject
        ? entitySchema.shape["metadata"]
        : undefined;
    return metadata instanceof z.ZodObject
      ? editableFieldsOf(metadata)
      : undefined;
  }

  getCreateFieldsSchema(type: string): FrontmatterSchema | undefined {
    const editable = this.getEditableFieldsSchema(type);
    const createOnly = this.entityAdapters.get(type)?.createFieldsSchema;
    if (!createOnly) return editable;
    return editable ? editable.extend(createOnly.shape) : createOnly;
  }

  /**
   * Merge registered frontmatter extensions into a base schema.
   * Returns the base schema unchanged if no extensions exist,
   * or undefined if the base schema is undefined.
   */
  private mergeExtensions(
    type: string,
    baseSchema?: FrontmatterSchema,
  ): FrontmatterSchema | undefined {
    if (!baseSchema) {
      return undefined;
    }

    const extensions = this.getFrontmatterExtensions(type);
    if (!extensions.length) {
      return baseSchema;
    }

    let merged = baseSchema;
    for (const ext of extensions) {
      merged = merged.safeExtend(ext.shape);
    }
    return merged.superRefine((value, context) => {
      for (const extension of extensions) {
        const extensionValue = Object.fromEntries(
          Object.keys(extension.shape).flatMap((key) =>
            Object.hasOwn(value, key) ? [[key, value[key]]] : [],
          ),
        );
        const result = extension.safeParse(extensionValue);
        if (!result.success) {
          for (const issue of result.error.issues) {
            context.addIssue({
              code: "custom",
              path: [...issue.path],
              message: issue.message,
            });
          }
        }
      }
    });
  }
}

/**
 * The top-level metadata keys an entity schema declares. A retired field is
 * dropped from stored metadata, so the schema must not require it. A
 * metadata migration (`z.preprocess`) is looked through to the shape it
 * migrates into.
 */
function declaredMetadataKeys(
  schema: UnknownEntitySchema,
): ReadonlySet<string> {
  if (!(schema instanceof z.ZodObject)) return new Set();
  const declared: unknown = schema.shape["metadata"];
  const metadata = declared instanceof z.ZodPipe ? declared.out : declared;
  return metadata instanceof z.ZodObject
    ? new Set(Object.keys(metadata.shape))
    : new Set();
}

/** A markdown type's header nests: refused, naming its nested keys. */
function refuseNestedHeader(
  type: string,
  header: z.ZodObject<z.ZodRawShape>,
): void {
  const nested = nestedHeaderKeys(header);
  if (nested.length > 0) {
    throw new Error(
      `Entity type registration failed: ${type}'s header nests ${nested.join(", ")}; a markdown header holds scalars and lists of scalars, and nested copy belongs in the body`,
    );
  }
}
