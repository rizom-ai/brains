import type { JobContract } from "@brains/contracts";
import type {
  BaseEntity,
  CreateResultAttachment,
  StubSource,
} from "@brains/entity-service";
import type { z } from "@brains/utils/zod";
import type { EntityVisibility } from "./entity-storage-contract";

/**
 * What a first-party create route answers through its runtime: the
 * ordinary create, a queued create or a stored one, each marked so only the
 * brain's runtime performs it, and the mark that lands a generation's
 * result under the next free id.
 */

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
        /** What fills it, when it holds nothing until then. */
        readonly generationStub?: StubSource;
        /**
         * It names what the person gave, such as an address: when its job is
         * refused it stays, marked failed. Unset, an empty one is taken back.
         */
        readonly keepRefused?: boolean | undefined;
        /** Unset, the store's default; set, a record that exists at another is refused. */
        readonly visibility?: EntityVisibility | undefined;
        /**
         * Write it under the next free id when `entityId` is taken, rather
         * than reuse the record that has it; the job fills, and the answer
         * names, the id written.
         */
        readonly deduplicate?: boolean | undefined;
        /**
         * Whether the job may fill the record that has `entityId` already.
         * One it may not fill stays as it is, and the placeholder is written
         * as a deduplicated one. Unset, any record is filled.
         */
        readonly fills?: ((existing: BaseEntity) => boolean) | undefined;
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
  /** A deduplicated create names its actual id, not the requested one. */
  readonly attachment?:
    CreateResultAttachment | StoredCreate["attachment"] | undefined;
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

export const ordinaryCreateKey: unique symbol = Symbol("rizom.ordinary-create");
export const queuedCreateKey: unique symbol = Symbol("rizom.queued-create");
export const storedCreateKey: unique symbol = Symbol("rizom.stored-create");
export const deduplicatedKey: unique symbol = Symbol(
  "rizom.deduplicated-generation",
);

/** Whether a generation's result asks to land under the next free id. */
export function isDeduplicated(result: object): boolean {
  return Reflect.get(result, deduplicatedKey) === true;
}

/** A resolution only the runtime's accessor marks; elsewhere, a refusal. */
export function marked(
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
