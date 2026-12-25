import {
  editableFieldsOf,
  type BaseEntity,
  type CreateCheck,
  type CreateInterceptor,
  type GenerationEnqueuer,
  type EntityAdapter,
  type IEntityRegistry,
  type PersistValidator,
  type UploadSaveHandlerRegistration,
} from "@brains/entity-service";
import type { MockEntityStore } from "./mock-entity-store";

/**
 * An EntityRegistry double over the same store the service double reads.
 *
 * Registering a type has to land where the service will look for it, which is
 * why the store is passed in rather than rebuilt here. The interceptors and
 * upload handlers are the registry's own — nothing else reads them.
 */
export function createMockEntityRegistry(
  store: MockEntityStore,
): IEntityRegistry {
  const createInterceptors = new Map<string, CreateInterceptor>();
  const createChecks = new Map<string, CreateCheck>();
  const generationEnqueuers = new Map<string, GenerationEnqueuer>();
  const uploadSaveHandlers: UploadSaveHandlerRegistration[] = [];
  const persistValidators = new Map<string, PersistValidator>();
  // The types registered here, apart from the store's, which the service
  // double also fills when a test writes an entity of a type nobody registered.
  const registered = new Set<string>();

  const registry: IEntityRegistry = {
    registerEntityType: (type, _schema, adapter, config) => {
      // As the real registry: a type has one registration.
      if (registered.has(type)) {
        throw new Error(
          `Entity type registration failed for ${type}: Entity type is already registered`,
        );
      }
      registered.add(type);
      store.types.add(type);
      store.adapters.set(type, adapter);
      store.typeConfigs.set(type, config ?? {});
    },
    unregisterEntityType: (type): void => {
      registered.delete(type);
      store.types.delete(type);
      store.adapters.delete(type);
      store.typeConfigs.delete(type);
      createInterceptors.delete(type);
      createChecks.delete(type);
      generationEnqueuers.delete(type);
    },
    getSchema: (): never => {
      throw new Error("Not implemented");
    },
    getAdapter: <
      TEntity extends BaseEntity<TMetadata>,
      TMetadata = Record<string, unknown>,
    >(
      type: string,
    ): EntityAdapter<TEntity, TMetadata> => {
      const adapter = store.adapters.get(type);
      if (!adapter) {
        throw new Error(`No adapter registered for entity type: ${type}`);
      }
      // A heterogeneous registry cannot prove the stored adapter matches the
      // caller-chosen T; the real EntityRegistry asserts at exactly this point
      // for the same reason.
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see the comment above
      return adapter as EntityAdapter<TEntity, TMetadata>;
    },
    hasEntityType: (type: string) => store.types.has(type),
    validateEntity: (type: string, entity: unknown): BaseEntity => {
      const adapter = store.adapters.get(type);
      if (adapter) return adapter.schema.parse(entity);
      throw new Error(`No schema registered for entity type: ${type}`);
    },
    getAllEntityTypes: () => Array.from(store.types),
    getEntityTypeConfig: store.typeConfig,
    getWeightMap: () => ({}),
    getReferenceFreezes: () =>
      new Map(
        [...store.typeConfigs].flatMap(([type, config]) =>
          config?.freezesReferences
            ? [[type, config.freezesReferences] as const]
            : [],
        ),
      ),
    getContainment: () =>
      new Map(
        [...store.typeConfigs].flatMap(([type, config]) => {
          const container = config?.containedIn;
          return container === undefined ? [] : [[type, container] as const];
        }),
      ),
    registerCreateInterceptor: (type, interceptor) => {
      createInterceptors.set(type, interceptor);
    },
    getCreateInterceptor: (type) => createInterceptors.get(type),
    registerCreateCheck: (type, check) => {
      createChecks.set(type, check);
    },
    getCreateCheck: (type) => createChecks.get(type),
    registerGenerationEnqueuer: (type, enqueuer) => {
      generationEnqueuers.set(type, enqueuer);
    },
    getGenerationEnqueuer: (type) => generationEnqueuers.get(type),
    registerUploadSaveHandler: (registration): void => {
      uploadSaveHandlers.push(registration);
    },
    getUploadSaveHandler: (mediaType) =>
      uploadSaveHandlers.find((registration) =>
        registration.mediaTypes.some((pattern) =>
          pattern.endsWith("/*")
            ? mediaType.startsWith(pattern.slice(0, -1))
            : mediaType === pattern,
        ),
      ),
    // As the real registry: a type's validators are kept for its writes,
    // each run after the ones registered before it.
    registerPersistValidator: (type, validator): void => {
      const existing = persistValidators.get(type);
      persistValidators.set(
        type,
        existing
          ? async (entity, context): Promise<void> => {
              await existing(entity, context);
              await validator(entity, context);
            }
          : validator,
      );
    },
    getPersistValidator: (type) => persistValidators.get(type),
    extendFrontmatterSchema: (): void => {},
    // As the real registry: the adapter's schema, with the extensions this
    // double never records merged in.
    getEffectiveFrontmatterSchema: (type: string) =>
      store.adapters.get(type)?.frontmatterSchema,
    getEditableFieldsSchema: (type: string) => {
      const schema = store.adapters.get(type)?.frontmatterSchema;
      return schema && editableFieldsOf(schema);
    },
    getCreateFieldsSchema: (type: string) => {
      const adapter = store.adapters.get(type);
      const editable =
        adapter?.frontmatterSchema &&
        editableFieldsOf(adapter.frontmatterSchema);
      const createOnly = adapter?.createFieldsSchema;
      if (!createOnly) return editable;
      return editable ? editable.extend(createOnly.shape) : createOnly;
    },
    getFrontmatterExtensions: () => [],
    getGroupings: () => [],
    registerGroupingSource: (): never => {
      throw new Error("createMockShell: grouping source is not mocked");
    },
    ensureGroupingsCurrent: async (): Promise<void> => {},
    captureGroupingWriteGuard: () => async (): Promise<void> => {},
    getGroupingSourceType: () => undefined,
    getPendingGroupingProjections: () => [],
    completeGroupingProjections: () => {},
    validateGroupings: (groupings): void => {
      if (groupings.length > 0)
        throw new Error("createMockShell: grouping registry is not mocked");
    },
    replaceGroupings: (groupings): void => {
      if (groupings.length > 0)
        throw new Error("createMockShell: grouping registry is not mocked");
    },
    getGrouping: (): never => {
      throw new Error("createMockShell: grouping registry is not mocked");
    },
    registerGrouping: (): never => {
      throw new Error("createMockShell: grouping registry is not mocked");
    },
    projectMetadata: (_type, _content, metadata) => metadata,
    projectStoredMetadata: (_type, _content, metadata) => metadata,
    groupingFields: (): string[] => [],
    isGroupingContributor: (): boolean => false,
  };

  return registry;
}
