import { bodyFields, type FieldMapping } from "@brains/content-formatters";
export { leadAndSections } from "@brains/content-formatters";
import {
  SdkError,
  type ActorRef,
  type BusContract,
  type ImageAspectRatio,
  type JobContract,
  type PublishMediaData,
  type PublishProvider,
} from "@brains/contracts";
import {
  findEntityByIdentifier,
  type BaseEntity,
  type ContentVisibility,
  type CreateResultAttachment,
  type IEntityService,
  type SearchWithDistancesRequest,
  type AssetSource,
  type StageAssetOptions,
  type StagedAsset,
  type EntityReadText,
} from "@brains/entity-service";
import { isPlainRecord } from "@brains/utils/predicates";
import type { IMessagingNamespace } from "../base/context-types";
import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import { generateMarkdownWithFrontmatter } from "@brains/entity-service";
import type { AnchorProfile } from "../contracts/identity";
import type { AIGenerationSchema } from "./ai-types";
import type { UniqueTitleContext } from "../service/create-entity-with-unique-title";
import type {
  AnyEntityDefinition,
  DataSourceListOptions,
  EntityCreateRoute,
  EntityCreateUploadReader,
  EntityGenerationAI,
  EntityGenerationDeclaration,
  EntityGenerationLink,
  EntityGenerationResult,
  EntityJobDeclaration,
  EntityJobHandleContext,
  EntityOf,
  EntityBytes,
  EntityReader,
  OwnedEntityWriter,
} from "./entity-definition-contract";
import type {
  EncodedEntityMarkdown,
  EntityMarkdownCodec,
  EntityMetadataInput,
  EntityMetadataSchema,
  EntityVisibility,
} from "./entity-storage-contract";
import type { SchemaValue } from "../internal/schema-value";
import {
  attachFirstPartyRuntime,
  firstPartyRuntimeOf,
} from "../internal/first-party-runtime";
import type { RetryScope } from "@brains/utils/retry-backoff";
import type { EntityPluginContext } from "./context";
import type {
  ProjectionWaveInput,
  ProjectionWriteIntent,
} from "./projection-rule";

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
      readonly visibility?: EntityVisibility | undefined;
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
  "getEntityTypes" | "listEntities" | "getEntity" | "getEntityRaw"
>;

/** What an ordinary create takes in place of the request's own. */
export interface OrdinaryCreateDocument {
  readonly title?: string | undefined;
  /** The whole document: its frontmatter, read as its fields, and its body. */
  readonly document: string;
  readonly fields?: Readonly<Record<string, unknown>> | undefined;
}

export interface OrdinaryCreateOptions {
  /** The request's target, resolved from the identifier it named. */
  readonly targetEntityId?: string | undefined;
}

/** The placeholder a queued create wrote, which its job fills. */
export interface QueuedPlaceholder {
  readonly entityId: string;
  readonly contentHash: string;
}

/** How a queued create's job is attributed to the caller who asked. */
export interface QueuedAttribution {
  /** Unset, content work. */
  readonly operationType?: "content_operations" | "data_processing" | undefined;
  /** The caller's channel, so the job's progress reaches them there. */
  readonly channel?: boolean | undefined;
}

export interface QueuedCreate {
  /** The record the job fills, and the answer names. */
  readonly entityId: string;
  /** Unset, the job fills a record that already exists. */
  readonly placeholder?:
    | {
        readonly content: string;
        readonly metadata: Readonly<Record<string, unknown>>;
        /** Unset, the store's default; set, a record that exists at another is refused. */
        readonly visibility?: EntityVisibility | undefined;
        /**
         * Write it under the next free id when `entityId` is taken, rather
         * than reuse the record that has it; the job fills, and the answer
         * names, the id written.
         */
        readonly deduplicate?: boolean | undefined;
      }
    | undefined;
  readonly job: {
    readonly contract: JobContract<z.ZodType>;
    /**
     * The job's input, or the input built from the placeholder as written:
     * its id and the content hash of what was stored.
     */
    readonly data:
      | Readonly<Record<string, unknown>>
      | ((written: QueuedPlaceholder) => unknown);
    /**
     * Queue the job with the caller as its requester, for attribution: as
     * content work, or as the attribution says, routed to the caller's
     * channel when it asks for one.
     */
    readonly attributed?: boolean | QueuedAttribution | undefined;
  };
  /** Unset, the answer names no attachment. */
  readonly attachment?: CreateResultAttachment | undefined;
}

/**
 * A complete record a first-party route stores: its content as written, or
 * bytes the runtime stages and publishes with the record, whose content is
 * then their asset reference. Bytes need an asset-backed type.
 */
export type StoredCreate = {
  attachment(written: { readonly entityId: string }): CreateResultAttachment;
} & (
  | {
      readonly record: {
        readonly id: string;
        readonly content: string;
        readonly metadata: Readonly<Record<string, unknown>>;
      };
      readonly bytes?: undefined;
    }
  | {
      readonly record: {
        readonly id: string;
        readonly metadata: Readonly<Record<string, unknown>>;
      };
      readonly bytes: Uint8Array;
      /** The largest the bytes may be; the contract ceiling when unset. */
      readonly maxBytes?: number | undefined;
    }
);

/** Where an untyped view reads, and the scope it reads each type at. */
export interface AnyEntityBinding {
  readonly service: AnyEntityService;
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
  linkInto(entityId: string, link: EntityGenerationLink): Promise<void>;
}

/** What binding a call's runtime needs. */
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
  /** Asset reads (and writes) outside a contract job; unset, the job's. */
  readonly assets?: EntityRuntimeAssets | undefined;
}

const entityRuntimeKey = Symbol("rizom.entity-runtime");

/** Every runtime the brain bound, so one read back is known to be one. */
const boundEntityRuntimes = new WeakSet<object>();
const ordinaryCreateKey = Symbol("rizom.ordinary-create");
const queuedCreateKey = Symbol("rizom.queued-create");
const storedCreateKey = Symbol("rizom.stored-create");
const contractJobKey = Symbol("rizom.contract-job");
const deduplicatedKey = Symbol("rizom.deduplicated-generation");

/** Whether a generation's result asks to land under the next free id. */
export function isDeduplicated(result: object): boolean {
  return Reflect.get(result, deduplicatedKey) === true;
}

/** A resolution only the runtime's accessor marks; elsewhere, a refusal. */
function marked(
  key: symbol,
  refuse: string,
  value: object,
): {
  readonly refuse: string;
} {
  const resolution = { refuse };
  Object.defineProperty(resolution, key, {
    value: Object.freeze(value),
    enumerable: false,
  });
  return Object.freeze(resolution);
}

/**
 * The ordinary create a route answered, when it did: the document it hands
 * on, or `null` for the request as made, and the target it resolved.
 */
export function ordinaryCreateOf(resolution: object):
  | {
      document: OrdinaryCreateDocument | null;
      options: OrdinaryCreateOptions;
    }
  | undefined {
  const found: unknown = Reflect.get(resolution, ordinaryCreateKey);
  if (typeof found !== "object" || found === null) return undefined;
  const document: unknown = Reflect.get(found, "document");
  const targetEntityId: unknown = Reflect.get(found, "targetEntityId");
  return {
    document: isOrdinaryCreateDocument(document) ? document : null,
    options: typeof targetEntityId === "string" ? { targetEntityId } : {},
  };
}

/** The queued create a route answered, when it did. */
export function queuedCreateOf(resolution: object): QueuedCreate | undefined {
  const found: unknown = Reflect.get(resolution, queuedCreateKey);
  return isQueuedCreate(found) ? found : undefined;
}

/** The stored create a route answered, when it did. */
export function storedCreateOf(resolution: object): StoredCreate | undefined {
  const found: unknown = Reflect.get(resolution, storedCreateKey);
  return isStoredCreate(found) ? found : undefined;
}

function isQueuedCreate(value: unknown): value is QueuedCreate {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof Reflect.get(value, "entityId") === "string" &&
    typeof Reflect.get(value, "job") === "object"
  );
}

function isStoredCreate(value: unknown): value is StoredCreate {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof Reflect.get(value, "record") === "object" &&
    typeof Reflect.get(value, "attachment") === "function"
  );
}

function isOrdinaryCreateDocument(
  value: unknown,
): value is OrdinaryCreateDocument {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof Reflect.get(value, "document") === "string"
  );
}

/**
 * A first-party job another package queues through its contract: the
 * queued data is the contract's input, as written, with no requester
 * beside it, and the job runs as the package, as the entity plugin
 * classes' job handlers did. Declared in a type's `jobs` under the local
 * name its contract's type scopes to; the runtime refuses any other.
 */
export function contractJob<TInputSchema extends z.ZodType>(
  contract: JobContract<TInputSchema>,
  declaration: {
    /** Slots of its own, beside the shared ones; see EntityJobDeclaration. */
    readonly slots?: number | undefined;
    handle(
      context: EntityJobHandleContext<z.output<TInputSchema>>,
    ): Promise<unknown>;
  },
): EntityJobDeclaration<TInputSchema> {
  const job = {
    input: contract.input,
    ...(declaration.slots !== undefined && { slots: declaration.slots }),
    handle: declaration.handle,
  };
  Object.defineProperty(job, contractJobKey, {
    value: Object.freeze({ type: contract.type }),
    enumerable: false,
  });
  return Object.freeze(job);
}

/** The contract a declared job answers, when it is a contract job. */
export function contractJobOf(
  declaration: object,
): { readonly type: string } | undefined {
  const found: unknown = Reflect.get(declaration, contractJobKey);
  if (typeof found !== "object" || found === null) return undefined;
  const type: unknown = Reflect.get(found, "type");
  return typeof type === "string" ? { type } : undefined;
}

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
    ): Promise<BaseEntity | null> =>
      service.getEntity({
        entityType: request.entityType,
        id: request.id,
        ...visibility(request.entityType),
      }),
    find: (
      entityType: string,
      identifier: string,
    ): Promise<BaseEntity | null> =>
      findEntityByIdentifier(
        service,
        { entityType, identifier },
        { visibilityScope: scope ? scope(entityType) : "public" },
      ),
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
  const where = "a data source";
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
    anyEntities: { service },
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

/** What a first-party entity type's answer is handed with its request. */
export interface EntityAnswerContext<TRequest> {
  readonly request: TRequest;
  /** The package that asked, as the bus stamps it. */
  readonly sender: string;
  /** The declaring type's reads and writes, as the package acting as itself. */
  readonly entities: EntityReader & OwnedEntityWriter<AnyEntityDefinition>;
}

/** A first-party contract a type answers, declared with `entityAnswer`. */
export interface EntityAnswerDeclaration {
  readonly contract: BusContract<z.ZodType, z.ZodType>;
  handle(context: EntityAnswerContext<unknown>): Promise<unknown>;
  readonly everyProcess?: boolean | undefined;
}

/**
 * Answer a first-party contract under the channel it already has, such as
 * `note:capture`, as an entity plugin class answered it: as the package,
 * in the main process, or in every process with `everyProcess`. The
 * request reaches the handler parsed, and the answer reaches the asker
 * only when the contract accepts it; a failure crosses in its public form.
 */
export function entityAnswer<
  const TRequest extends z.ZodType,
  const TResponse extends z.ZodType,
>(
  contract: BusContract<TRequest, TResponse>,
  handle: (
    context: EntityAnswerContext<z.output<TRequest>>,
  ) => Promise<SchemaValue<TResponse>>,
  options: { readonly everyProcess?: boolean | undefined } = {},
): EntityAnswerDeclaration {
  const erased: BusContract<z.ZodType, z.ZodType> = contract;
  return Object.freeze({
    contract: erased,
    handle: (context: EntityAnswerContext<unknown>): Promise<unknown> =>
      handle({ ...context, request: contract.schema.parse(context.request) }),
    ...(options.everyProcess === true && { everyProcess: true }),
  });
}

const entityAnswersKey = Symbol("rizom.entity-answers");

/**
 * A first-party definition that also answers first-party contracts: the
 * definition, carrying its answers under a key no public type names, which
 * the runtime registers with the type and releases when it shuts down.
 */
export function answering<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  answers: readonly EntityAnswerDeclaration[],
): TDefinition {
  return Object.freeze({
    ...definition,
    [entityAnswersKey]: Object.freeze([...answers]),
  });
}

/** The first-party answers a definition carries, when it carries any. */
export function entityAnswersOf(
  definition: object,
): readonly EntityAnswerDeclaration[] {
  const found: unknown = Reflect.get(definition, entityAnswersKey);
  return Array.isArray(found) ? found : [];
}

const bodyTemplateKey = Symbol("rizom.body-template");

/**
 * A first-party definition whose body has a shape of its own: the
 * definition, carrying the scaffold its body starts from under a key no
 * public type names, which the runtime gives as its adapter's body template
 * (the vault's template for a new record).
 */
export function withBodyTemplate<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  template: string,
): TDefinition {
  return Object.freeze({ ...definition, [bodyTemplateKey]: template });
}

/** The body template a definition carries, or none. */
export function bodyTemplateOf(definition: object): string {
  const found: unknown = Reflect.get(definition, bodyTemplateKey);
  return typeof found === "string" ? found : "";
}

const displayTitleKey = Symbol("rizom.display-title");

/** How a record is named from the whole record read, as its adapter named it. */
export type RecordDisplayTitle<TDefinition extends AnyEntityDefinition> =
  (record: {
    readonly id: string;
    readonly content: string;
    readonly metadata: z.output<TDefinition["metadata"]>;
    readonly created: string;
    readonly updated: string;
  }) => string | undefined;

/**
 * A first-party definition whose adapter named a record from the whole
 * record, its dates among it: the definition, carrying how it names a
 * record under a key no public type names, which the runtime gives as its
 * adapter's display title (a summary with no recorded start is named by the
 * day it was stored). A definition that declares the public displayTitle
 * is refused: one record has one name.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-entity-runtime).
 */
export function withDisplayTitle<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  title: RecordDisplayTitle<TDefinition>,
): TDefinition {
  if (definition.displayTitle) {
    throw new Error(
      `Entity "${definition.type}" already declares a display title`,
    );
  }
  return Object.freeze({ ...definition, [displayTitleKey]: title });
}

/**
 * The whole-record title a definition carries, read from a record as read:
 * none for a record whose metadata the type does not read, or for a
 * definition that carries none.
 */
export function recordDisplayTitleOf(definition: AnyEntityDefinition):
  | ((
      entity: {
        readonly id: string;
        readonly content: string;
        readonly created: string;
        readonly updated: string;
      },
      metadata: unknown,
    ) => string | undefined)
  | undefined {
  const found: unknown = Reflect.get(definition, displayTitleKey);
  if (typeof found !== "function") return undefined;
  return (entity, metadata) => {
    const parsed = definition.metadata.safeParse(metadata);
    if (!parsed.success) return undefined;
    const title: unknown = Reflect.apply(found, undefined, [
      {
        id: entity.id,
        content: entity.content,
        metadata: parsed.data,
        created: entity.created,
        updated: entity.updated,
      },
    ]);
    return typeof title === "string" ? title : undefined;
  };
}

const persistValidatorKey = Symbol("rizom.persist-validator");

/** A persistence check that reads the record's id, as an entity plugin class's did. */
export type RecordPersistValidator = (entity: {
  readonly id: string;
  readonly content: string;
  readonly visibility: EntityVisibility;
}) => void | Promise<void>;

/**
 * A first-party definition whose class checked every write against the
 * record's id as well as its document: the definition, carrying the check
 * under a key no public type names, which the runtime runs before every
 * create and update of the type, as it runs the public validatePersist (a
 * form whose id is not a slug is refused). A definition that declares the
 * public validatePersist is refused: one type has one check.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-entity-runtime).
 */
export function withPersistValidator<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  validator: RecordPersistValidator,
): TDefinition {
  if (definition.validatePersist) {
    throw new Error(
      `Entity "${definition.type}" already declares a persist check`,
    );
  }
  return Object.freeze({ ...definition, [persistValidatorKey]: validator });
}

/** The id-reading persist check a definition carries, or none. */
export function recordPersistValidatorOf(
  definition: object,
): RecordPersistValidator | undefined {
  const found: unknown = Reflect.get(definition, persistValidatorKey);
  return typeof found === "function"
    ? async (entity): Promise<void> => {
        await Reflect.apply(found, undefined, [entity]);
      }
    : undefined;
}

const folderTitlesKey = Symbol("rizom.folder-titles");

/** How a record names the folders above it, as its adapter did. */
export type FolderTitles<TDefinition extends AnyEntityDefinition> = (record: {
  readonly content: string;
  readonly metadata: z.output<TDefinition["metadata"]>;
}) => Array<string | undefined>;

/**
 * A first-party definition whose records stand in folders the type can
 * name: the definition, carrying how a record names the folders above it
 * under a key no public type names, which the runtime gives as its
 * adapter's folder titles (a book section's headings title the parts its
 * id stands in, in Studio's tree).
 */
export function withFolderTitles<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  titles: FolderTitles<TDefinition>,
): TDefinition {
  return Object.freeze({ ...definition, [folderTitlesKey]: titles });
}

/**
 * The folder titles a definition carries, read from a record as read: none
 * for a record whose metadata the type does not read, or for a definition
 * that carries none.
 */
export function folderTitlesOf(
  definition: AnyEntityDefinition,
):
  | ((entity: { readonly content: string }) => Array<string | undefined>)
  | undefined {
  const found: unknown = Reflect.get(definition, folderTitlesKey);
  if (typeof found !== "function") return undefined;
  return (entity) => {
    const metadata = definition.metadata.safeParse(
      Reflect.get(entity, "metadata"),
    );
    if (!metadata.success) return [];
    const titles: unknown = Reflect.apply(found, undefined, [
      { content: entity.content, metadata: metadata.data },
    ]);
    return Array.isArray(titles)
      ? titles.map((title) => (typeof title === "string" ? title : undefined))
      : [];
  };
}

const restatedMetadataKey = Symbol("rizom.restated-metadata");

/** The metadata as the document a type wrote states it. */
export type RestateMetadata = (
  metadata: Readonly<Record<string, unknown>>,
) => Record<string, unknown>;

/**
 * A first-party definition whose encode writes what its metadata did not
 * state, such as a slug resolved from the title: the definition, carrying
 * how its metadata reads once that document is written, under a key no
 * public type names. The runtime stores the restated metadata beside the
 * document, so the next write reads what the file now says.
 */
export function restatingMetadata<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  restate: RestateMetadata,
): TDefinition {
  return Object.freeze({ ...definition, [restatedMetadataKey]: restate });
}

/** How a definition restates its stored metadata, when it does. */
export function restatedMetadataOf(
  definition: object,
): RestateMetadata | undefined {
  const found: unknown = Reflect.get(definition, restatedMetadataKey);
  return typeof found === "function"
    ? (metadata): Record<string, unknown> => {
        const restated: unknown = Reflect.apply(found, undefined, [metadata]);
        return isPlainRecord(restated) ? restated : { ...metadata };
      }
    : undefined;
}

const urlRouteKey = Symbol("rizom.url-route");

/**
 * A first-party definition created from a URL alone, as system_create hands
 * on a `source: { kind: "url" }` request and as the link plugin class's
 * interceptor captured it: the route that decides such a create, carried
 * under a key no public type names. A URL beside content or a prompt goes
 * the way content or a prompt goes.
 */
export function withUrlRoute<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  route: EntityCreateRoute<TDefinition["metadata"]>,
): TDefinition {
  return Object.freeze({ ...definition, [urlRouteKey]: route });
}

/** The route a definition carries for a create from a URL alone. */
export function urlRouteOf(definition: object): EntityCreateRoute | undefined {
  const found: unknown = Reflect.get(definition, urlRouteKey);
  return isCreateRoute(found) ? found : undefined;
}

function isCreateRoute(value: unknown): value is EntityCreateRoute {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof Reflect.get(value, "resolve") === "function"
  );
}

/** A stored document as a codec is handed it: its body and its header. */
export interface StoredDocument {
  readonly content: string;
  readonly frontmatter: Readonly<Record<string, unknown>>;
}

/**
 * A stored document with its body read from the line under its header, as a
 * class adapter that wrote a blank line between the two read it.
 */
export function bodyUnderHeader(document: StoredDocument): StoredDocument {
  return { ...document, content: document.content.replace(/^\n+/u, "") };
}

/**
 * The codec of a first-party declared type whose read is its stored
 * document and whose metadata is derived from part of its header, as an
 * entity plugin class kept one (its adapter's toMarkdown over existing
 * frontmatter): the header holds what the type records, parsed by its
 * schema; metadata indexes only what `deriveMetadata` takes from it; a
 * read hands back the whole document, the header as stored and the body;
 * a write states the header fields metadata names and the serializer keeps
 * the rest of the header once, in the order of the document it replaces,
 * as every write keeps it. An exception to metadata being the frontmatter, for a type whose header
 * holds what must not be indexed (a mail item's sender and source) or what
 * is too large to (a traffic snapshot's days).
 *
 * With `readAsWritten`, a read is the stored document byte for byte, its
 * visibility line included, as a class adapter that never parsed its
 * document read it; a header that does not parse still reads, with empty
 * metadata, so an editor can show it for repair (the grouping definitions
 * document). Writes are the same either way.
 *
 * `prepare` reads the stored document before it is decoded, for a type
 * whose class read it differently (a body written from the line under its
 * header, a retired section dropped). `encode` replaces the write, for a
 * type whose class wrote more than the header fields metadata names.
 */
export function storedDocumentCodec<
  THeader extends z.ZodObject,
  TMetadataSchema extends EntityMetadataSchema,
>(options: {
  readonly header: THeader;
  readonly deriveMetadata: (
    header: z.output<THeader>,
  ) => z.input<TMetadataSchema>;
  readonly readAsWritten?: boolean | undefined;
  readonly prepare?: ((document: StoredDocument) => StoredDocument) | undefined;
  readonly encode?: EntityMarkdownCodec<TMetadataSchema>["encode"] | undefined;
}): EntityMarkdownCodec<TMetadataSchema> {
  const headerKeys = new Set(Object.keys(options.header.shape));
  const codec: EntityMarkdownCodec<TMetadataSchema> = {
    decode: (
      document,
    ): { content: string; metadata: z.input<TMetadataSchema> } => {
      const { content, frontmatter } = options.prepare?.(document) ?? document;
      const { visibility: _visibility, ...stored } = frontmatter;
      const parsed = options.header.parse(stored);
      return {
        // The whole document, its header as stored.
        content: generateMarkdownWithFrontmatter(content, stored),
        metadata: options.deriveMetadata(parsed),
      };
    },
    // The header fields metadata names, over the document handed in, which
    // is this codec's content: the rest of its header is kept from it.
    encode:
      options.encode ??
      (({ content, metadata }): EncodedEntityMarkdown => ({
        content,
        frontmatter: Object.fromEntries(
          Object.entries(metadata).filter(([key]) => headerKeys.has(key)),
        ),
      })),
  };
  if (options.readAsWritten === true) readAsWrittenCodecs.add(codec);
  if (!options.encode) documentEncodingCodecs.add(codec);
  documentDecoders.add(codec.decode);
  return codec;
}

/** What a codec that reads the old stored form as well states about both. */
interface StoredForms {
  readonly header?: z.ZodObject | undefined;
  readonly oldHeader?: z.ZodObject | undefined;
  readonly places?: readonly (readonly string[])[] | undefined;
  readonly bodyFields?: readonly string[] | undefined;
  readonly bodyFieldsSchema?: z.ZodObject | undefined;
}

const storedForms = new WeakMap<object, StoredForms>();

/**
 * The codec of a first-party type that reads two stored forms
 * (docs/external-plugin-authoring.md, The stored format): one `decode` reads a file in either,
 * and `encode` writes the new form. The old form is read until its
 * decoder is removed, one minor release after 0.2.0; it is never written.
 */
export function storedFormCodec<
  TMetadataSchema extends EntityMetadataSchema,
>(options: {
  readonly decode: EntityMarkdownCodec<TMetadataSchema>["decode"];
  readonly encode: NonNullable<EntityMarkdownCodec<TMetadataSchema>["encode"]>;
  /**
   * The header the type writes, presented to Studio and the Obsidian vault.
   * Without it, the header is the type's metadata.
   */
  readonly header?: z.ZodObject;
  /**
   * The old form's header, when its keys are not the new one's: the type
   * owns them, so rewriting an old file leaves none of them behind.
   */
  readonly oldHeader?: z.ZodObject;
  /**
   * Header keys that stand for one another across the two forms, each group
   * one place in the header: a file converted to the new form keeps the
   * order its author gave.
   */
  readonly places?: readonly (readonly string[])[];
  /** Header keys the new form states in the body. */
  readonly bodyFields?: readonly string[];
  /**
   * Fields the new form keeps in its body that are fields, not writing, as
   * an editor presents them beside the header: read from a stored document
   * and written back into it by this codec. Each is a body field too.
   */
  readonly bodyFieldsSchema?: z.ZodObject;
  /** A read is the stored document byte for byte (storedDocumentCodec's). */
  readonly readAsWritten?: boolean;
}): EntityMarkdownCodec<TMetadataSchema> {
  const codec: EntityMarkdownCodec<TMetadataSchema> = {
    decode: options.decode,
    encode: options.encode,
  };
  const presented = Object.keys(options.bodyFieldsSchema?.shape ?? {});
  storedForms.set(codec, {
    header: options.header,
    oldHeader: options.oldHeader,
    places: options.places,
    bodyFields:
      options.bodyFields || presented.length > 0
        ? [...new Set([...(options.bodyFields ?? []), ...presented])]
        : undefined,
    bodyFieldsSchema: options.bodyFieldsSchema,
  });
  if (options.readAsWritten === true) readAsWrittenCodecs.add(codec);
  return codec;
}

/** What a codec states about the two stored forms it reads, if it reads two. */
export function storedFormsOf(
  codec: object | undefined,
): StoredForms | undefined {
  return codec ? storedForms.get(codec) : undefined;
}

/** The stored-document codecs whose encoded content is the whole document. */
const documentEncodingCodecs = new WeakSet<object>();

/**
 * Whether a codec's encode hands back the whole stored document as its
 * content, its header included, rather than the body alone: the header it
 * encodes is laid over the document's own.
 */
export function encodesWholeDocument(codec: object | undefined): boolean {
  return codec !== undefined && documentEncodingCodecs.has(codec);
}

/** The decoders whose content is the whole stored document. */
const documentDecoders = new WeakSet<object>();

/**
 * Whether a codec's decode hands back the whole stored document as its
 * content, its header included: a stored-document codec's, or a codec that
 * reads with one's `decode`. What such a type reads and is handed to write
 * is its document, never a body alone.
 */
export function decodesWholeDocument(codec: object | undefined): boolean {
  return (
    codec !== undefined &&
    "decode" in codec &&
    typeof codec.decode === "function" &&
    documentDecoders.has(codec.decode)
  );
}

/**
 * States that a codec written by hand reads its stored document whole: its
 * decode hands back the header and the body as content, as a
 * stored-document codec's does, so what the type is handed to write is its
 * document.
 */
export function readingStoredDocument<TCodec extends { decode: object }>(
  codec: TCodec,
): TCodec {
  documentDecoders.add(codec.decode);
  return codec;
}

/** The stored-document codecs whose read is the document as written. */
const readAsWrittenCodecs = new WeakSet<object>();

/** Whether a codec reads its stored document as written. */
export function readsAsWritten(codec: object | undefined): boolean {
  return codec !== undefined && readAsWrittenCodecs.has(codec);
}

const publishedStatusesKey = Symbol("rizom.published-statuses");

/**
 * A first-party definition whose class's adapter declared the statuses a
 * published-only read (a production site build) publishes: exactly those,
 * so a record without one of them is not published, under a key no public
 * type names (an agent directory publishes approved agents only). The
 * statuses are independent of the publish-action policy, `config.publish`.
 * An empty list is refused.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-entity-runtime).
 */
export function withPublishedStatuses<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  statuses: readonly string[],
): TDefinition {
  if (statuses.length === 0) {
    throw new Error(
      `Entity "${definition.type}" must publish at least one status`,
    );
  }
  return Object.freeze({
    ...definition,
    [publishedStatusesKey]: Object.freeze([...statuses]),
  });
}

const unpublishedStatusesKey = Symbol("rizom.unpublished-statuses");

/**
 * A first-party definition whose records are published unless their status
 * is one of these, such as a document still rendering or one that failed:
 * every other status, and no status at all, counts as published for a
 * published-only read. An empty list is refused.
 */
export function withUnpublishedStatuses<
  TDefinition extends AnyEntityDefinition,
>(definition: TDefinition, statuses: readonly string[]): TDefinition {
  if (statuses.length === 0) {
    throw new Error(
      `Entity "${definition.type}" must withhold at least one status`,
    );
  }
  return Object.freeze({
    ...definition,
    [unpublishedStatusesKey]: Object.freeze([...statuses]),
  });
}

/** The statuses a definition withholds from publishing, when it states them. */
export function unpublishedStatusesOf(
  definition: object,
): readonly string[] | undefined {
  const statuses: unknown = Reflect.get(definition, unpublishedStatusesKey);
  return Array.isArray(statuses) &&
    statuses.every((status) => typeof status === "string")
    ? statuses
    : undefined;
}

/** The statuses a definition publishes, when it states them. */
export function publishedStatusesOf(
  definition: object,
): readonly string[] | undefined {
  const statuses: unknown = Reflect.get(definition, publishedStatusesKey);
  return Array.isArray(statuses) &&
    statuses.every((status) => typeof status === "string")
    ? statuses
    : undefined;
}

const frontmatterSchemaKey = Symbol("rizom.frontmatter-schema");

/**
 * A first-party definition whose file header is not its metadata states the
 * header as its frontmatter schema, as its entity plugin class's adapter
 * declared it: what Studio's editor, the Obsidian vault's templates and
 * frontmatter extensions read as the type's frontmatter. A type that
 * states none keeps its metadata as its frontmatter. A type whose metadata
 * holds what its class kept out of the file (a generation error, a stated
 * slug) states the file's own, with the defaults its class gave.
 */
export function withFrontmatterSchema<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  schema: z.ZodObject,
): TDefinition {
  return Object.freeze({ ...definition, [frontmatterSchemaKey]: schema });
}

/** The frontmatter schema a definition states, if it states one. */
export function frontmatterSchemaOf(
  definition: object,
): z.ZodObject | undefined {
  const schema: unknown = Reflect.get(definition, frontmatterSchemaKey);
  return schema instanceof z.ZodObject ? schema : undefined;
}

/** How a first-party generation came out: the record it wrote, or why it failed. */
export type GenerationOutcome =
  | {
      readonly written: {
        readonly entityId: string;
        /** The title the record was written with, when it has one. */
        readonly title?: string | undefined;
      };
    }
  | { readonly failed: string };

/**
 * What a first-party generation's step after it runs is given: its parsed
 * input (none when the input itself was refused), how it came out, and the
 * package's messaging, jobs and retry scope, as an entity plugin class's
 * generation handler had them.
 */
export interface GenerationOutcomeContext<TInput> {
  readonly input: TInput | undefined;
  readonly outcome: GenerationOutcome;
  readonly messaging: EntityPluginContext["messaging"];
  readonly jobs: EntityPluginContext["jobs"];
  readonly retries: RetryScope;
}

export type GenerationStep<TInput> = (
  context: GenerationOutcomeContext<TInput>,
) => Promise<void>;

/** What a first-party publish provider is built with besides its logger. */
export interface PublishProviderRuntime {
  /** The plugin's messaging, to ask a contract's owner at publish time. */
  readonly messaging: Pick<IMessagingNamespace, "request">;
}

type ProviderBuilder = (
  logger: Logger,
  runtime: PublishProviderRuntime,
) => PublishProvider;

const providerBuilders = new WeakMap<PublishProvider, ProviderBuilder>();

/**
 * A first-party publish provider built with the plugin's logger, as an
 * entity plugin class built its client with a child of its own, and with the
 * plugin's messaging, to ask for what it needs at publish time: the runtime
 * builds it when it hands the provider to the publish pipeline. Until then
 * it carries its name and refuses to publish.
 */
export function loggedProvider(
  name: string,
  build: ProviderBuilder,
): PublishProvider {
  const provider: PublishProvider = Object.freeze({
    name,
    publish: async (): Promise<never> => {
      throw new Error(
        `Publish provider "${name}" is built by the brain's runtime`,
      );
    },
  });
  providerBuilders.set(provider, build);
  return provider;
}

/** The provider to hand the publish pipeline: built, when it is built by the runtime. */
export function builtProvider(
  provider: PublishProvider,
  logger: Logger,
  runtime: PublishProviderRuntime,
): PublishProvider {
  return providerBuilders.get(provider)?.(logger, runtime) ?? provider;
}

const afterGenerationKey = Symbol("rizom.after-generation");

/**
 * A first-party generation with a step after it runs: once its record is
 * written, told the id written (the next free one when its own was taken)
 * and the title it was written with;
 * when it fails, told why. The step rides on the declaration under a key no
 * public type names.
 */
export function afterGeneration<
  TInputSchema extends z.ZodType,
  TMetadataSchema extends AnyEntityDefinition["metadata"],
>(
  generation: EntityGenerationDeclaration<TInputSchema, TMetadataSchema>,
  step: GenerationStep<z.output<TInputSchema>>,
): EntityGenerationDeclaration<TInputSchema, TMetadataSchema> {
  return Object.freeze({ ...generation, [afterGenerationKey]: step });
}

/** The step a generation carries after it runs, when it carries one. */
export function afterGenerationOf(
  declaration: object,
): GenerationStep<unknown> | undefined {
  const found: unknown = Reflect.get(declaration, afterGenerationKey);
  return typeof found === "function"
    ? (context): Promise<void> =>
        Promise.resolve(Reflect.apply(found, undefined, [context]))
    : undefined;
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

/**
 * The codec of a first-party type whose new stored form
 * (docs/external-plugin-authoring.md, The stored format) states some of its header fields in its
 * body: one section per field, in the compact layout, under the text its
 * author wrote (bodyFields). It reads either form, the old one with every
 * field in the header, and writes the new; a field brought back to the
 * header takes its place in the schema's order.
 */
export function bodyFieldsCodec<
  TMetadataSchema extends EntityMetadataSchema,
>(options: {
  readonly metadata: TMetadataSchema;
  /** The metadata fields the new form states in the body, in its order. */
  readonly bodyFields: readonly string[];
  /** The body's mappings, when the fields' schema does not give them. */
  readonly mappings?: FieldMapping[];
  /** The body a read hands back, from the text its author wrote. */
  readonly content?: (content: string) => string;
  /** Above the body its author wrote, for a body that is itself sections. */
  readonly place?: "below" | "above";
  /** Above the author's text: the heading it sits under when it opens on none. */
  readonly leadHeading?: string;
  /**
   * The old form's header, when it is not the metadata; the new form's,
   * shown to Studio and the vault, is it without the moved fields.
   */
  readonly header?: z.ZodObject;
  /** The header fields a write states, from its metadata; all by default. */
  readonly stated?: (
    metadata: Record<string, unknown>,
  ) => Record<string, unknown>;
}): EntityMarkdownCodec<TMetadataSchema> {
  const { metadata } = options;
  const stated =
    options.stated ??
    ((values: Record<string, unknown>): Record<string, unknown> => values);
  const fields = bodyFields(metadata, options.bodyFields, {
    ...(options.mappings && { mappings: options.mappings }),
    ...(options.place && { place: options.place }),
    ...(options.leadHeading && { leadHeading: options.leadHeading }),
  });
  const authored = options.content ?? ((content: string): string => content);
  return storedFormCodec<TMetadataSchema>({
    decode: ({ content, frontmatter }) => {
      const read = fields.read(frontmatter, content);
      return {
        content: authored(read.lead),
        // A stated old header reads first, its defaults filled.
        metadata: metadata.parse(
          options.header ? options.header.parse(read.header) : read.header,
        ),
      };
    },
    encode: ({ content, metadata: values }) => {
      const written = fields.write(stated(metadata.parse(values)), content);
      return { content: written.body, frontmatter: written.header };
    },
    header: options.header
      ? z.object(
          Object.fromEntries(
            Object.entries(options.header.shape).filter(
              ([key]) => !options.bodyFields.includes(key),
            ),
          ),
        )
      : fields.nextHeader,
    oldHeader: options.header ?? metadata,
    places: [Object.keys(metadata.shape)],
    bodyFields: options.bodyFields,
  });
}
