import type { BaseEntity, EntitySchema } from "@brains/entity-service";
import type { ViewTemplate } from "@brains/templates";
import type { AnchorProfile } from "../contracts/identity";
import type { AttachmentProvider } from "../service/attachment-registry";

/** A type's source-derived artifacts and the media context their providers read. */

/** One stored record a media provider reads. */
export interface MediaEntityRequest {
  readonly entityType: string;
  readonly id: string;
  /** As stored, with its file's header, rather than decoded. */
  readonly source?: boolean | undefined;
}

/** Records of one type a media provider reads, such as a singleton. */
export interface MediaEntityListRequest {
  readonly entityType: string;
  readonly options?:
    | {
        readonly limit?: number | undefined;
        /** As stored, with each file's header, rather than decoded. */
        readonly source?: boolean | undefined;
        readonly sortFields?:
          | ReadonlyArray<{
              readonly field: string;
              readonly direction: "asc" | "desc";
            }>
          | undefined;
        /**
         * Records whose metadata field starts with a prefix, such as a
         * container's members: a book's sections.
         */
        readonly metadataPrefix?: Readonly<Record<string, string>> | undefined;
      }
    | undefined;
}

/**
 * The entity reads a media provider uses: a stored record, or one parsed by
 * the schema that proves its shape. Reads see public records only; a
 * request cannot name another visibility.
 */
export interface MediaEntityReads {
  getEntity(request: MediaEntityRequest): Promise<BaseEntity | null>;
  getEntity<T extends BaseEntity>(
    request: MediaEntityRequest,
    schema: EntitySchema<T>,
  ): Promise<T | null>;
  listEntities(request: MediaEntityListRequest): Promise<BaseEntity[]>;
  listEntities<T extends BaseEntity>(
    request: MediaEntityListRequest,
    schema: EntitySchema<T>,
  ): Promise<T[]>;
}

/**
 * What an attachment provider is built with: the media members providers
 * use, as frozen, bound, read-only handles. `EntityPluginContext` satisfies
 * it, so a provider factory works for declared and class-based types alike.
 */
export interface MediaAttachmentContext {
  readonly domain: string | undefined;
  readonly themeCSS: string;
  readonly identity: { getProfile(): AnchorProfile };
  readonly entityService: MediaEntityReads;
  /** Registered view templates an artifact is rendered from. */
  readonly views: { get(name: string): ViewTemplate | undefined };
}

/**
 * A source-derived artifact of this type. The provider is a factory because
 * the media context exists only once the type is registered; the runtime
 * registers it and releases it on shutdown.
 */
export interface EntityAttachmentDeclaration {
  /** Semantic attachment type, e.g. "printable" or "og-image". */
  readonly type: string;
  provider(context: MediaAttachmentContext): AttachmentProvider;
}
