import type { ContentVisibility } from "@brains/contracts";
import type { EntityTypeClassification } from "./entity-type-classification";
import type { SortField } from "./entity-read-types";
import type { StorageFormat } from "./yaml-storage";

export type ReferenceFreeze = NonNullable<
  EntityTypeConfig["freezesReferences"]
>;

/** Only the active reference policies, keyed by the type declaring them. */
export interface FreezeRegistry {
  getReferenceFreezes(): ReadonlyMap<string, ReferenceFreeze>;
}

/** One date a type's records hold that people plan by. */
export interface EntityDate {
  /** The metadata field holding the day: `2027-03-15`. */
  readonly field: string;
  /** What the date is to people, such as Due or Deadline. */
  readonly label: string;
  /** The statuses in which it still counts; every one when left out. */
  readonly statuses?: readonly string[] | undefined;
}

/** Where a type's records say what is to be done next about them. */
export interface EntityNextStep {
  /** The metadata field holding it, in words: `Send the budget`. */
  readonly field: string;
  /** The statuses in which it is work to do; every one when left out. */
  readonly statuses?: readonly string[] | undefined;
}

export type ProjectionSourceRole =
  "canonical" | "primary" | "secondary" | "supporting" | "ambient" | "excluded";

/**
 * Configuration for entity type registration
 */
export interface EntityTypeConfig {
  /** Plugin-owned semantic role, defaulting to content. System types cannot contribute to groupings. */
  classification?: EntityTypeClassification;
  /** Score multiplier for search results (default: 1.0) */
  weight?: number;
  /** Whether to generate embeddings for this entity type (default: true).
   *  Set to false for entity types with non-textual content (e.g., images). */
  embeddable?: boolean;
  /** Whether to index serialized content in full-text search (default: true).
   *  Set to false for binary entity types. Mutations remove stale FTS rows. */
  fullTextSearchable?: boolean;
  /** Whether a search that names no entity types includes this type (default: true).
   *  Set to false for entities derived from the brain's own answers, so they are
   *  not retrieved as sources; a search naming the type still finds them, and
   *  raw-distance search is unaffected. */
  includeInBroadSearch?: boolean;
  /** Binary storage policy. Absence means text content. */
  binaryStorage?: "data-url" | "asset";
  /**
   * The largest one record's bytes may be, for an asset-backed type that
   * keeps larger files than the default: its mirrored files are imported up
   * to this size. Unset, the importer's default applies.
   */
  assetMaxBytes?: number;
  /**
   * How a text type's records are stored as files: markdown (the default),
   * or YAML, for a type whose record is data with no body; its files are
   * YAML once the store writes the next form (docs/external-plugin-authoring.md, The stored format).
   */
  storage?: StorageFormat;
  /** Default system_list order, applied by the entity service before pagination. */
  defaultSort?: SortField[];
  /** Accepts upload text extraction through system_create extract-markdown. */
  markdownImport?: boolean;
  /**
   * Whether the type's records are written to the content repo as files
   * (default: true). False for records that must never leave the database,
   * such as a copy of another brain's entity: no file is written for one,
   * no file is read as one, and its having no file is never a deletion.
   */
  contentRepo?: boolean;
  /**
   * What happens to a deleted record's file in the content repo's history:
   * kept (the default), or purged, for records whose deletion is a promise
   * to the people they came from. A purged type's deleted files are taken
   * out of every commit, locally and on the remote, in a daily batch.
   */
  deletedHistory?: "kept" | "purged";
  /**
   * Frontmatter keys this type no longer owns. Stored entities may still
   * carry them: they are read past, never written back, and removed from
   * stored content by `rewriteRetiredFields`.
   */
  retiredFields?: readonly string[];
  /**
   * Retired keys whose stored value the type still reads, moving it to its
   * new field when it parses. Unlike `retiredFields` they reach the parser;
   * like them they are never written back and are rewritten on start.
   */
  translatedFields?: readonly string[];
  /**
   * Top-level fields an ordinary save does not set, such as who carries a
   * project: whoever writes, a value the write carries for one is dropped
   * and the stored one stays. Only a write that names the field in its
   * `guardedFields` option sets it, from the action that decided who may.
   */
  guardedFields?: readonly string[];
  /**
   * The type's own minimum action policy, from whoever registers it. It
   * tightens wildcard defaults without relaxing stricter rules, including
   * `never`, so an admin-only type stays protected without its bundle's rule.
   * An explicit per-type instance entry still overrides, action by action.
   */
  actionPolicy?: Partial<
    Record<
      "create" | "update" | "delete" | "extract" | "publish",
      "never" | "admin" | "trusted" | "public"
    >
  >;
  /** Whether this entity type may be used as source material for derived projections (default: true).
   *  Set to false for projection outputs that would create feedback loops. */
  projectionSource?: boolean;
  /** Default source authority role for derived projections. Entity types own
   *  their durable/source character; consumers may map roles to local policy. */
  projectionSourceRole?: ProjectionSourceRole;
  /**
   * What the brain says of itself, which anyone is told: its words come from
   * no other brain. A write from another brain's words is refused, where any
   * other entry is kept from the public.
   */
  ownWordsOnly?: boolean;
  /**
   * The metadata fields that name the entry whose text this type quotes, as a
   * comment quotes the passage it is on. An entity of the type is written
   * from the brains that entry was, and follows it when they change.
   */
  quotesEntry?: { typeField: string; idField: string };
  /**
   * The type this one is contained in, as a book's sections are in their
   * book: a contained entity's id starts with its container's id, it is
   * stored in its container's folder, shown under it, and deleted with it.
   * One level only; a container's own ids are flat.
   */
  containedIn?: string;
  /**
   * Whether the type's schema marks a translatable field, so its entries can
   * have language versions. Read off the effective schema by the registry;
   * a type does not declare it.
   */
  translatable?: boolean;
  /**
   * The group this collection type's members join it through, as posts join
   * a series: a list field on the member named after this type, holding the
   * collection's title, which people choose. Studio shows it as a built-in
   * group, with its members and their count.
   */
  memberGroup?: { label: string; multiple: boolean };
  /**
   * The source types this type's generation uses up. Once the result is saved,
   * sources of these types are deleted as the requester and under their
   * delete policy. `system_generate` says so in its confirmation, and
   * refuses a source of any other type. Sources of an unlisted type are
   * kept. Absent, a generation keeps every source.
   */
  consumesSources?: readonly string[];
  /** Keep these sources as history after generation, under their update policy. */
  supersedesSources?: readonly string[];
  /**
   * The dates people plan by, such as when a card is due. A calendar shows
   * each on its day, to whoever may read the record, without knowing the type.
   */
  dates?: readonly EntityDate[];
  /**
   * What is to be done next about a record. Tasks shows it among the tasks,
   * to whoever may read the record, and leads to the record, where it is done.
   */
  nextStep?: EntityNextStep;
  /** While in one of these statuses, hold the local entries addressed by this array field read-only. */
  freezesReferences?: {
    field: string;
    statuses: readonly string[];
    types: readonly string[];
  };
  /**
   * Whether a record of this type must belong somewhere: where at least one
   * grouping applies to the type, every create and update is refused unless
   * the record carries a value in one of them. A brain with no grouping for
   * the type asks nothing more, and the placeholder of a generation, queued
   * or failed, is exempt. Absent, a record may float free.
   */
  requiresGroupingMembership?: boolean;
  /**
   * The one visibility every record of this type has, for a type whose
   * readers are part of what it is: the brain's public identity is always
   * public, the grouping definitions always shared. A create or update at
   * any other is refused, and Studio offers no visibility choice for it.
   * Absent, each record has its own.
   */
  fixedVisibility?: ContentVisibility;
  /**
   * The visibility a new record of this type starts at when nobody named one,
   * for a type that is not everyone's by default, such as an event. Studio
   * offers it first, and a file that names none is read as it. Whoever makes
   * or edits the record can still choose another. Absent, it starts public.
   */
  defaultVisibility?: ContentVisibility;
  /** Publish semantics for status-bearing entity types. Statuses listed here
   *  represent publication commitment/execution states and require the
   *  `publish` entity action when entered or modified. */
  publish?: {
    publishStatuses: string[];
    /**
     * Fields an entry must fill before it is queued or published. A draft
     * may leave them empty; the publishing plugin refuses until it does not.
     */
    requiredFields?: string[] | undefined;
  };
}
