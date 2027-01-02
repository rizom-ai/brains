import {
  SdkError,
  type ActorRef,
  type ImageAspectRatio,
  type PublishMediaData,
} from "@brains/contracts";
import {
  findEntityByIdentifier,
  type BaseEntity,
  type ContentVisibility,
  type EntityContentForm,
  type IEntityService,
  type ProjectionRuleStanding,
  type SearchWithDistancesRequest,
  type AssetSource,
  type StageAssetOptions,
  type StagedAsset,
  type EntityReadText,
} from "@brains/entity-service";
import type { Logger } from "@brains/utils/logger";
import type { z } from "@brains/utils/zod";
import type { AnchorProfile } from "../contracts/identity";
import type { AIGenerationSchema } from "./ai-types";
import type { UniqueTitleContext } from "../service/create-entity-with-unique-title";
import type {
  AnyEntityDefinition,
  DataSourceListOptions,
  EntityCreateUploadReader,
  EntityGenerationAI,
  EntityGenerationLink,
  EntityGenerationResult,
  EntityOf,
  EntityBytes,
  EntityReader,
} from "./entity-definition-contract";
import type {
  EntityMetadataInput,
  EntityVisibility,
} from "./entity-storage-contract";
import {
  attachFirstPartyRuntime,
  firstPartyRuntimeOf,
} from "../internal/first-party-runtime";
import type {
  ProjectionWaveInput,
  ProjectionWriteIntent,
} from "./projection-rule";
import {
  deduplicatedKey,
  marked,
  ordinaryCreateKey,
  queuedCreateKey,
  storedCreateKey,
  type OrdinaryCreateDocument,
  type OrdinaryCreateOptions,
  type QueuedCreate,
  type StoredCreate,
} from "./entity-create-resolutions";

/**
 * Internal runtime capabilities bound to one entity callback's call, for
 * first-party packages only. A first-party definition reaches them with
 * `entityRuntime(context)` on the context it was handed; the public context
 * types never name them, and a context the runtime did not build has none.
 *
 * Each keeps the call's authority: `nearest` reads at the call's
 * visibility, `packageEntities` reads only the declaring package's own
 * types, at every visibility, and nothing here writes.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-entity-runtime)
 * until each capability is public or no first-party package needs it.
 */
export interface EntityRuntime {
  /**
   * Records of a type nearest a query by embedding distance, closest
   * first, at the call's visibility. Distances are raw cosine distances.
   */
  nearest<TDefinition extends AnyEntityDefinition>(
    definition: TDefinition,
    query: string,
    options?: { maxDistance?: number; limit?: number },
  ): Promise<Array<{ entity: EntityOf<TDefinition>; distance: number }>>;
  /** One structured AI answer to a free-form prompt. */
  generateObject<TSchema extends z.ZodType>(
    prompt: string,
    schema: TSchema,
  ): Promise<z.output<TSchema>>;
  /**
   * Generate through a template the declaring type declares, named
   * locally, in the brain's voice when asked, as the entity plugin classes
   * generated through their own templates from create routes, checks and
   * job handlers. A template the type does not declare is refused.
   */
  readonly generate: EntityGenerationAI["generate"];
  /**
   * A generation's result, marked so the runtime creates it under the next
   * free id when its own is taken, as the entity plugin classes' generations
   * created with `deduplicateId`. A generation filling an allocated entity
   * keeps that entity's id. Elsewhere the mark has no effect.
   */
  deduplicated<TResult extends EntityGenerationResult>(
    result: TResult,
  ): TResult;
  /** Reads of the declaring package's own types, at every visibility. */
  readonly packageEntities: EntityReader;
  /**
   * A create route's answer that hands the request to the ordinary create,
   * as an entity plugin's interceptor continued it: unchanged, or with this
   * title and content in place of the request's and its stated fields
   * folded in, and with the target it resolved. The runtime performs it at
   * the caller's authority, choosing the id from the title and making it
   * unique, as the direct create does. Outside the brain's runtime it is a
   * refusal.
   */
  ordinaryCreate(
    document?: OrdinaryCreateDocument,
    options?: OrdinaryCreateOptions,
  ): { readonly refuse: string };
  /**
   * A create route's answer that writes a pending placeholder and queues a
   * contract job to fill it, as an entity plugin's interceptor did: an
   * existing record with the placeholder's id is reused, not written over,
   * and one at a different visibility than the request asks is refused. The
   * placeholder is written as the caller, and the route is answered
   * `generating` with the job's id. Outside the brain's runtime it is a
   * refusal.
   */
  queued(create: QueuedCreate): { readonly refuse: string };
  /**
   * A create route's answer that writes a complete record as the caller,
   * under the next free id when this one is taken, and answers `created`.
   * Outside the brain's runtime it is a refusal.
   */
  stored(create: StoredCreate): { readonly refuse: string };
  /**
   * Untyped reads of any entity type, at the call's own scope: a data
   * source's build scope (public, and only published records in a
   * production build), a create route's public scope, which the entity
   * plugin classes read targets and sources at, or a contract job's run.
   * They never widen the scope and never write.
   */
  readonly anyEntities: AnyEntityReads;
  /** The brain's image model. Contract jobs only. */
  readonly images: EntityRuntimeImages;
  /** Attachments other types provide, such as a rendered PDF. Contract jobs only. */
  readonly attachments: EntityRuntimeAttachments;
  /** The runtime's shared upload store. Contract jobs only. */
  readonly uploads: EntityCreateUploadReader;
  /**
   * Asset-backed records of the declaring type: bytes staged and saved as a
   * record whose content is their reference, published in that record's
   * own mutation, and bytes read through a record the call can see.
   * Contract jobs only.
   */
  readonly assets: EntityRuntimeAssets;
  /** Retire an earlier, unused asset of the declaring type. Contract jobs only. */
  readonly retireAsset: ContractJobRuntimeBinding["retireAsset"];
  /** The package's logger, as its entity plugin class logged. */
  readonly logger: Logger;
  /**
   * Who asked for a create: the interface, the signed-in user and the
   * channel, when there is one, as the entity plugin classes' interceptors
   * read their execution context. Create routes and their checks only.
   */
  readonly caller: EntityCreateCaller;
  /** The anchor's profile, as the shell's identity holds it now, read-only. */
  readonly identity: EntityRuntimeIdentity;
  /**
   * Run the declaring type's own generation on this input, in process and
   * as the package, writing its record to the store, and answer the job's
   * result, as the entity plugin classes' evals ran their generation
   * handlers. Evals only.
   */
  runGeneration(
    input: unknown,
    options?: EvalGenerationOptions,
  ): Promise<EvalGenerationResult>;
  /**
   * One of the declaring type's own projection rules, run as production
   * runs it, with no wave, memo or write: what it would write, as an eval
   * measures the rule, on the same run a first-party service's runtime
   * uses. A rule the declaring type does not declare is refused. Evals only.
   */
  runProjectionRule(
    ruleId: string,
    options?: { readonly inputs?: readonly ProjectionWaveInput[] },
  ): Promise<readonly ProjectionWriteIntent[]>;
  /**
   * Whether one of the declaring type's own projection rules is at work,
   * failed, or has nothing to do. A rule the declaring type does not declare
   * is refused. Dashboard widgets only.
   */
  projectionRuleStanding(ruleId: string): Promise<ProjectionRuleStanding>;
  /**
   * Point a target at a record of the declaring type: set a field, or add
   * to a list, dropping entries the record supersedes. The generation-link
   * rules hold, and the target must be visible at the run's read scope, but
   * the target's action policy does not: the write is the runtime's own
   * follow-up on a target the enqueuer named, as the entity plugin classes'
   * job handlers made it. Contract jobs only.
   */
  linkInto(entityId: string, link: EntityGenerationLink): Promise<void>;
}

/** A step of an eval's generation run, as its job reported it. */
export interface EvalGenerationProgress {
  readonly progress: number;
  readonly message?: string | undefined;
}

export interface EvalGenerationOptions {
  /** Told each progress step the generation reports. */
  readonly onProgress?:
    ((step: EvalGenerationProgress) => void | Promise<void>) | undefined;
}

/** A generation job's result: whether it wrote, what, and its extras. */
export type EvalGenerationResult = Readonly<Record<string, unknown>> & {
  readonly success: boolean;
  readonly entityId?: string | undefined;
  readonly error?: string | undefined;
};

/** Read-only, untyped reads across entity types. */
export interface AnyEntityReads {
  getEntityTypes(): string[];
  listEntities(request: {
    readonly entityType: string;
    readonly options?:
      | {
          readonly filter?:
            | {
                readonly metadata?:
                  Readonly<Record<string, unknown>> | undefined;
              }
            | undefined;
          readonly limit?: number | undefined;
        }
      | undefined;
  }): Promise<BaseEntity[]>;
  getEntity(request: {
    readonly entityType: string;
    readonly id: string;
  }): Promise<BaseEntity | null>;
  /** What an ordinary read of the type hands back in content: a body or a document. */
  getEntityReadForm(entityType: string): EntityContentForm;
  /** A record by its id, else its slug, else its title. */
  find(entityType: string, identifier: string): Promise<BaseEntity | null>;
}

export interface EntityRuntimeIdentity {
  getProfile(): AnchorProfile;
}

export interface EntityRuntimeImages {
  canGenerate(): boolean;
  generate(
    prompt: string,
    options?: { readonly aspectRatio?: ImageAspectRatio | undefined },
  ): Promise<{
    readonly dataUrl: string;
    /** What the call cost in micro-USD, as the provider reported it; absent when unknown. */
    readonly costMicroUsd?: number | undefined;
  }>;
  /** Whether the image model can redraw a picture it is given. */
  canEdit(): boolean;
  /**
   * The picture redrawn following the prompt, at the size asked for (square
   * by default), with what the call cost; throws when the image model
   * cannot edit (see {@link canEdit}).
   */
  edit(
    image: { readonly bytes: Uint8Array; readonly mediaType: string },
    prompt: string,
    options?: {
      readonly size?: "1024x1024" | "1536x1024" | "1024x1536" | undefined;
    },
  ): Promise<{
    readonly dataUrl: string;
    /** What the call cost in micro-USD, as the provider reported it; absent when unknown. */
    readonly costMicroUsd?: number | undefined;
  }>;
  /** Whether the brain has a model that reads images. */
  canDescribe(): boolean;
  /** What that model sees in the image, following the instruction. */
  describe(
    image: { readonly bytes: Uint8Array; readonly mediaType: string },
    instruction: string,
  ): Promise<string | undefined>;
}

/**
 * Asset-backed records: their bytes staged, saved and read. A save writes
 * only the declaring type, over the record its id names or as a new one;
 * reads go through a record visible at the call's scope, never a bare
 * reference, so bytes that dedupe across visibilities never leak.
 */
export interface EntityRuntimeAssets {
  /** Durably stage bytes for one later save; unsaved bytes are swept. */
  stage(source: AssetSource, options?: StageAssetOptions): Promise<StagedAsset>;
  /** Discard staged bytes no save will publish. */
  discard(asset: StagedAsset): Promise<void>;
  /**
   * Save a record of the declaring type whose content is the staged
   * reference: over the record with this id, such as a pending placeholder,
   * or as a new one. The bytes publish in that write, or not at all.
   */
  save<TDefinition extends AnyEntityDefinition>(
    definition: TDefinition,
    id: string,
    record: {
      readonly metadata: EntityMetadataInput<TDefinition["metadata"]>;
      /**
       * How visible a new record is. One that is there keeps whoever may
       * read it, unless `replace` names the version this was decided on and
       * the record is kept for no group.
       */
      readonly visibility?: EntityVisibility | undefined;
      /** Replace only this stored revision, never create or upsert. */
      readonly replace?: EntityOf<TDefinition> | undefined;
      /** Save a new record, under the next free id when this one is taken. */
      readonly deduplicate?: boolean | undefined;
    },
    asset: StagedAsset,
  ): Promise<{ readonly entityId: string }>;
  /** The record as stored at the call's scope: its reference, no bytes. */
  getStored<TDefinition extends AnyEntityDefinition>(
    definition: TDefinition,
    id: string,
  ): Promise<EntityOf<TDefinition> | null>;
  /** A visible record's bytes as chunks; null when none is visible. */
  open(
    definition: AnyEntityDefinition,
    id: string,
  ): Promise<AsyncIterable<Uint8Array> | Iterable<Uint8Array> | null>;
  /** A visible record's whole bytes; null when none is visible. */
  read(definition: AnyEntityDefinition, id: string): Promise<Uint8Array | null>;
  /**
   * What is known of the text read from a visible record's file, for a type
   * found by it; null when none is visible or nothing is known yet.
   */
  text(
    definition: AnyEntityDefinition,
    id: string,
  ): Promise<EntityReadText | null>;
}

export interface EntityRuntimeAttachments {
  resolve(request: {
    readonly sourceEntityType: string;
    readonly sourceEntityId: string;
    readonly attachmentType: string;
  }): Promise<PublishMediaData | undefined>;
  /** The key the provider names for what its attachment depends on, if any. */
  key(request: {
    readonly sourceEntityType: string;
    readonly sourceEntityId: string;
    readonly attachmentType: string;
  }): Promise<string | undefined>;
}

/** The reads an untyped view reads through. */
export type AnyEntityService = Pick<
  IEntityService,
  | "getEntityTypes"
  | "listEntities"
  | "getEntity"
  | "getEntityRaw"
  | "getEntityReadForm"
>;

/** Where an untyped view reads, and the scope it reads each type at. */
export interface AnyEntityBinding {
  readonly service: AnyEntityService;
  /** Named generation inputs already read at this call's scope, including misses. */
  readonly sources?: {
    entityType: string;
    entries: ReadonlyMap<string, BaseEntity | null>;
  };
  /** Unset, the service is already scoped, as a build's is. */
  readonly scope?: ((entityType: string) => ContentVisibility) | undefined;
}

/** What a contract job's own capabilities are bound to. */
export interface ContractJobRuntimeBinding {
  readonly images: EntityRuntimeImages;
  readonly attachments: EntityRuntimeAttachments;
  readonly uploads: EntityCreateUploadReader;
  readonly assets: EntityRuntimeAssets;
  readonly logger: Logger;
  retireAsset(previous: BaseEntity, replacement: BaseEntity): Promise<void>;
  linkInto(entityId: string, link: EntityGenerationLink): Promise<void>;
}

/** Who asked for a create, as a first-party create route sees them. */
export interface EntityCreateCaller {
  readonly interfaceType: string;
  readonly actor: ActorRef;
  /** The signed-in user, when the actor is one. */
  readonly userId?: string | undefined;
  /** The conversation the create was asked for in, when it was asked in one. */
  readonly conversationId?: string | undefined;
  readonly channelId?: string | undefined;
  readonly channelName?: string | undefined;
}

/** What binding a call's runtime needs. */
export interface EntityRuntimeBinding {
  /** Where the call is, for the refusals of what it does not offer. */
  readonly where: string;
  /** Reads at the call's visibility. */
  readonly reader: EntityReader;
  /** Reads as the package acting as itself. */
  readonly packageReader: EntityReader;
  readonly ownsType: (entityType: string) => boolean;
  readonly searchWithDistances: (
    request: SearchWithDistancesRequest,
  ) => Promise<
    Array<{ entityId: string; entityType: string; distance: number }>
  >;
  readonly generateObject: <T>(
    prompt: string,
    schema: AIGenerationSchema<T>,
  ) => Promise<{ object: T }>;
  readonly anyEntities?: AnyEntityBinding | undefined;
  /** Template generation for the declaring type; unset, refused. */
  readonly generate?: EntityGenerationAI["generate"] | undefined;
  /** The package's logger; unset, a contract job's, else refused. */
  readonly logger?: Logger | undefined;
  readonly identity?: EntityRuntimeIdentity | undefined;
  readonly job?: ContractJobRuntimeBinding | undefined;
  /** Who asked, for a create route and its check; unset, refused. */
  readonly caller?: EntityCreateCaller | undefined;
  /** The declaring type's generation, run in process; unset, refused. */
  readonly runGeneration?: EntityRuntime["runGeneration"] | undefined;
  /** The declaring type's own projection rules, run; unset, refused. */
  readonly runProjectionRule?: EntityRuntime["runProjectionRule"] | undefined;
  /** How the declaring type's own projection rules stand; unset, refused. */
  readonly projectionRuleStanding?:
    EntityRuntime["projectionRuleStanding"] | undefined;
  /** Asset reads (and writes) outside a contract job; unset, the job's. */
  readonly assets?: EntityRuntimeAssets | undefined;
}

const entityRuntimeKey = Symbol("rizom.entity-runtime");

/** Every runtime the brain bound, so one read back is known to be one. */
const boundEntityRuntimes = new WeakSet<object>();

function ownTypesOnly(
  reader: EntityReader,
  ownsType: (entityType: string) => boolean,
): EntityReader {
  const own = (definition: AnyEntityDefinition): void => {
    if (!ownsType(definition.type)) {
      throw new SdkError("permission_denied", {
        message: `Package reads reach only the package's own types, not "${definition.type}"`,
      });
    }
  };
  return Object.freeze({
    get: async <TDefinition extends AnyEntityDefinition>(
      definition: TDefinition,
      id: string,
    ): Promise<EntityOf<TDefinition> | null> => {
      own(definition);
      return reader.get(definition, id);
    },
    list: async <TDefinition extends AnyEntityDefinition>(
      definition: TDefinition,
      options?: DataSourceListOptions,
    ): Promise<readonly EntityOf<TDefinition>[]> => {
      own(definition);
      return reader.list(definition, options);
    },
    count: async (definition: AnyEntityDefinition): Promise<number> => {
      own(definition);
      return reader.count(definition);
    },
    readBytes: async (
      definition: AnyEntityDefinition,
      id: string,
    ): Promise<EntityBytes | null> => {
      own(definition);
      return reader.readBytes(definition, id);
    },
  });
}

/** A capability a call does not offer, refused with where it is. */
function unavailable(name: string, where: string): () => never {
  return (): never => {
    throw new Error(`${name} is not available in ${where}`);
  };
}

function unavailableGenerate(where: string): EntityGenerationAI["generate"] {
  return async (): Promise<never> => {
    throw new Error(`generate is not available in ${where}`);
  };
}

function unavailableAnyEntities(where: string): AnyEntityReads {
  const refuse = unavailable("anyEntities", where);
  return Object.freeze({
    getEntityTypes: refuse,
    listEntities: refuse,
    getEntity: refuse,
    find: refuse,
    getEntityReadForm: refuse,
  });
}

function unavailableJob(where: string): ContractJobRuntimeBinding {
  return {
    images: Object.freeze({
      canGenerate: unavailable("images", where),
      generate: unavailable("images", where),
      canEdit: unavailable("images", where),
      edit: unavailable("images", where),
      canDescribe: unavailable("images", where),
      describe: unavailable("images", where),
    }),
    attachments: Object.freeze({
      resolve: unavailable("attachments", where),
      key: unavailable("attachments", where),
    }),
    uploads: Object.freeze({
      read: unavailable("uploads", where),
      readRecord: unavailable("uploads", where),
    }),
    assets: Object.freeze({
      stage: unavailable("assets", where),
      discard: unavailable("assets", where),
      save: unavailable("assets", where),
      getStored: unavailable("assets", where),
      open: unavailable("assets", where),
      read: unavailable("assets", where),
      text: unavailable("assets", where),
    }),
    retireAsset: unavailable("retireAsset", where),
    linkInto: unavailable("linkInto", where),
    logger: unavailableLogger(where),
  };
}

/** A logger that refuses, where the call has none to offer. */
function unavailableLogger(where: string): Logger {
  const refuse = unavailable("logger", where);
  return Object.freeze({
    silly: refuse,
    verbose: refuse,
    debug: refuse,
    info: refuse,
    warn: refuse,
    error: refuse,
    child: refuse,
    setUseStderr: refuse,
  });
}

/**
 * Untyped reads through the service the call is bound to. Requests are
 * rebuilt from the fields the view names, so no scope or option a caller
 * passes can widen what the call may read.
 */
function scopedAnyEntities({
  service,
  scope,
  sources,
}: AnyEntityBinding): AnyEntityReads {
  const visibility = (
    entityType: string,
  ): { visibilityScope?: ContentVisibility } =>
    scope ? { visibilityScope: scope(entityType) } : {};
  return Object.freeze({
    getEntityTypes: (): string[] => service.getEntityTypes(),
    listEntities: (
      request: Parameters<AnyEntityReads["listEntities"]>[0],
    ): Promise<BaseEntity[]> => {
      const metadata = request.options?.filter?.metadata;
      const limit = request.options?.limit;
      const scoped = visibility(request.entityType);
      return service.listEntities({
        entityType: request.entityType,
        options: {
          ...((metadata !== undefined || scoped.visibilityScope) && {
            filter: {
              ...(metadata !== undefined && { metadata: { ...metadata } }),
              ...scoped,
            },
          }),
          ...(limit !== undefined && { limit }),
        },
      });
    },
    getEntity: (
      request: Parameters<AnyEntityReads["getEntity"]>[0],
    ): Promise<BaseEntity | null> => {
      const { entityType, id } = request;
      if (sources?.entityType === entityType) {
        const input = sources.entries.get(id);
        if (input !== undefined) return Promise.resolve(input);
      }
      return service.getEntity({ entityType, id, ...visibility(entityType) });
    },
    find: (
      entityType: string,
      identifier: string,
    ): Promise<BaseEntity | null> =>
      findEntityByIdentifier(
        service,
        { entityType, identifier },
        { visibilityScope: scope ? scope(entityType) : "public" },
      ),
    getEntityReadForm: (entityType: string): EntityContentForm =>
      service.getEntityReadForm(entityType),
  });
}

function bindEntityRuntime(binding: EntityRuntimeBinding): EntityRuntime {
  const job = binding.job ?? unavailableJob(binding.where);
  return Object.freeze({
    async nearest<TDefinition extends AnyEntityDefinition>(
      definition: TDefinition,
      query: string,
      options: { maxDistance?: number; limit?: number } = {},
    ): Promise<Array<{ entity: EntityOf<TDefinition>; distance: number }>> {
      const { maxDistance, limit } = options;
      const hits = (
        await binding.searchWithDistances({
          query,
          types: [definition.type],
          ...(maxDistance !== undefined && { maxDistance }),
        })
      )
        .filter(
          (hit) =>
            hit.entityType === definition.type &&
            (maxDistance === undefined || hit.distance <= maxDistance),
        )
        .sort((left, right) => left.distance - right.distance);
      // Read at the call's visibility: a hit the caller may not see is not
      // a hit.
      const read = await Promise.all(
        hits.map(async (hit) => ({
          entity: await binding.reader.get(definition, hit.entityId),
          distance: hit.distance,
        })),
      );
      const visible = read.flatMap(({ entity, distance }) =>
        entity ? [{ entity, distance }] : [],
      );
      return limit === undefined ? visible : visible.slice(0, limit);
    },
    async generateObject<TSchema extends z.ZodType>(
      prompt: string,
      schema: TSchema,
    ): Promise<z.output<TSchema>> {
      const { object } = await binding.generateObject(prompt, schema);
      return schema.parse(object);
    },
    generate: binding.generate ?? unavailableGenerate(binding.where),
    deduplicated: <TResult extends EntityGenerationResult>(
      result: TResult,
    ): TResult => {
      const marked = { ...result };
      Object.defineProperty(marked, deduplicatedKey, {
        value: true,
        enumerable: false,
      });
      return marked;
    },
    packageEntities: ownTypesOnly(binding.packageReader, binding.ownsType),
    ordinaryCreate: (
      document?: OrdinaryCreateDocument,
      options?: OrdinaryCreateOptions,
    ): { readonly refuse: string } =>
      marked(
        ordinaryCreateKey,
        "This create hands on to the ordinary create, which only the brain's runtime performs",
        {
          document: document ? Object.freeze({ ...document }) : null,
          ...(options?.targetEntityId !== undefined && {
            targetEntityId: options.targetEntityId,
          }),
        },
      ),
    queued: (create: QueuedCreate): { readonly refuse: string } =>
      marked(
        queuedCreateKey,
        "This create queues a job, which only the brain's runtime performs",
        { ...create },
      ),
    stored: (create: StoredCreate): { readonly refuse: string } =>
      marked(
        storedCreateKey,
        "This create stores a record, which only the brain's runtime performs",
        { ...create },
      ),
    anyEntities: binding.anyEntities
      ? scopedAnyEntities(binding.anyEntities)
      : unavailableAnyEntities(binding.where),
    images: job.images,
    attachments: job.attachments,
    uploads: job.uploads,
    assets: binding.assets ?? job.assets,
    retireAsset: job.retireAsset,
    logger: binding.logger ?? job.logger,
    get caller(): EntityCreateCaller {
      if (!binding.caller) {
        throw new Error(`caller is not available in ${binding.where}`);
      }
      return binding.caller;
    },
    identity:
      binding.identity ??
      Object.freeze({ getProfile: unavailable("identity", binding.where) }),
    runGeneration:
      binding.runGeneration ??
      (async (): Promise<never> => {
        throw new Error(`runGeneration is not available in ${binding.where}`);
      }),
    runProjectionRule:
      binding.runProjectionRule ??
      (async (): Promise<never> => {
        throw new Error(
          `runProjectionRule is not available in ${binding.where}`,
        );
      }),
    projectionRuleStanding:
      binding.projectionRuleStanding ??
      (async (): Promise<never> => {
        throw new Error(
          `projectionRuleStanding is not available in ${binding.where}`,
        );
      }),
    linkInto: (entityId: string, link: EntityGenerationLink): Promise<void> =>
      job.linkInto(entityId, link),
  });
}

/**
 * A data source's read context with its internal runtime: untyped reads at
 * the build's own scope. A data source neither searches, generates, writes
 * nor creates, so those refuse.
 */
export function withDataSourceRuntime<TContext extends object>(
  context: TContext,
  service: AnyEntityService,
): Readonly<TContext> {
  return withOnly(context, "a data source", { anyEntities: { service } });
}

/**
 * What an entity type binds its Dashboard widgets to, with how the type's
 * own projection rules stand and nothing else.
 */
export function withDashboardRuntime<TContext extends object>(
  context: TContext,
  projectionRuleStanding: EntityRuntime["projectionRuleStanding"],
): Readonly<TContext> {
  return withOnly(context, "a dashboard widget", { projectionRuleStanding });
}

/** A context whose runtime refuses everything but what it is given. */
function withOnly<TContext extends object>(
  context: TContext,
  where: string,
  given: Pick<EntityRuntimeBinding, "anyEntities" | "projectionRuleStanding">,
): Readonly<TContext> {
  const refusingReader: EntityReader = Object.freeze({
    get: unavailable("packageEntities", where),
    list: unavailable("packageEntities", where),
    count: unavailable("packageEntities", where),
    readBytes: unavailable("packageEntities", where),
  });
  const runtime = bindEntityRuntime({
    where,
    reader: refusingReader,
    packageReader: refusingReader,
    ownsType: () => true,
    searchWithDistances: unavailable("nearest", where),
    generateObject: unavailable("generateObject", where),
    ...given,
  });
  return attachEntityRuntime(context, runtime);
}

/**
 * A callback context the runtime hands a definition, with the call's
 * internal runtime attached under a key no public type names. The context
 * is frozen afterwards, as every callback context is.
 */
export function withEntityRuntime<TContext extends object>(
  context: TContext,
  binding: EntityRuntimeBinding,
): Readonly<TContext> {
  return attachEntityRuntime(context, bindEntityRuntime(binding));
}

function attachEntityRuntime<TContext extends object>(
  context: TContext,
  runtime: EntityRuntime,
): Readonly<TContext> {
  boundEntityRuntimes.add(runtime);
  return Object.freeze(
    attachFirstPartyRuntime(context, entityRuntimeKey, runtime),
  );
}

function isEntityRuntime(value: object | undefined): value is EntityRuntime {
  return value !== undefined && boundEntityRuntimes.has(value);
}

/**
 * What `ensureUniqueTitle` reads, through a call's runtime: a record of
 * the title's id at the call's scope, one structured answer, and the
 * package's logger, as the entity plugin classes' generations read them.
 */
export function uniqueTitleContext(runtime: EntityRuntime): UniqueTitleContext {
  return {
    entityService: {
      getEntity: ({ entityType, id }) =>
        runtime.anyEntities.getEntity({ entityType, id }),
    },
    ai: {
      generateObject: async <T>(
        prompt: string,
        schema: AIGenerationSchema<T>,
      ): Promise<{ object: T }> => ({
        object: await runtime.generateObject(prompt, schema),
      }),
    },
    logger: runtime.logger,
  };
}

/**
 * The internal runtime bound to a callback's call. First-party packages
 * only: a context the brain's runtime did not build, such as a test double,
 * has none, and is refused.
 */
export function entityRuntime(context: object): EntityRuntime {
  const runtime = firstPartyRuntimeOf(context, entityRuntimeKey);
  if (!isEntityRuntime(runtime)) {
    throw new Error(
      "This context carries no entity runtime: entityRuntime() reaches internal capabilities of a callback context the brain's runtime built, for first-party packages only",
    );
  }
  return runtime;
}
