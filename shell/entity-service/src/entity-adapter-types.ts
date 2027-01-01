import type { BaseEntity, EntitySchema } from "@brains/contracts";
import type { BodyShape } from "@brains/utils/unkept-text";
import type { z } from "@brains/utils/zod";

/**
 * A stored file's text as a type's reader returns it: what was read and how
 * much of the file that is, counted in the reader's unit ("page" for a PDF).
 * A file with no text layer reads as `no-text`, a result, not a failure.
 */
export type FileText =
  | {
      readonly status: "read";
      readonly text: string;
      readonly unit: string;
      readonly read: number;
      readonly total: number;
    }
  | {
      readonly status: "no-text";
      readonly unit: string;
      readonly total: number;
    };

/** What a type declares to be found by its file's text. */
export interface EntityTextReader {
  /** Whether this entry is found by its file's text; one that is not is not indexed at all. */
  appliesTo(metadata: Record<string, unknown>): boolean;
  /** Read the file's text; throws, saying why, for bytes it cannot read. */
  read(bytes: Uint8Array): Promise<FileText>;
}

/**
 * What is known of an entry's file text: read, no text in it, or a failed
 * last attempt with nothing read before it.
 */
export type EntityReadText =
  FileText | { readonly status: "failed"; readonly error: string };

/** One metadata field a reader sees, under the label people call it. */
export interface EntityReaderField {
  readonly key: string;
  readonly label: string;
  /** How a stored value reads, such as `doing` as "Doing". */
  readonly values?: Readonly<Record<string, string>>;
}

/**
 * A type's reader declaration. `exclude` keeps every record of the type out
 * of sharing, with the reason a plugin author can read. Otherwise `fields`
 * names the metadata a reader sees, in order and no other, and `body` picks
 * the part of the stored record that is the reader's text.
 */
export type EntityReaderDeclaration =
  | {
      readonly exclude: string;
      readonly fields?: undefined;
      readonly body?: undefined;
    }
  | {
      readonly exclude?: undefined;
      readonly fields?: readonly EntityReaderField[];
      /** From the stored record, frontmatter included: what a reader reads. */
      readonly body?: (content: string) => string;
    };

/**
 * Interface for entity adapter - handles conversion between entities and markdown
 * following the hybrid storage model
 *
 * @template TEntity - The full entity type
 * @template TMetadata - The metadata type (defaults to Record<string, unknown>)
 */
export interface EntityAdapter<
  TEntity extends BaseEntity<TMetadata>,
  TMetadata = Record<string, unknown>,
> {
  entityType: string;

  /**
   * One declarative sentence describing what this entity type is. This is the
   * data the model reads to select `entityType`, replacing hardcoded example
   * phrasings in system instructions. Required: every type must define itself.
   */
  purpose: string;

  schema: EntitySchema<TEntity>;

  // Convert entity to markdown content (may include frontmatter for entity-specific fields)
  /**
   * The stored document for an entity. `form` is the stored form the store
   * writes (docs/external-plugin-authoring.md, The stored format); a type that reads two forms
   * writes this one, and every other type ignores it.
   */
  toMarkdown(entity: TEntity): string;

  // Extract entity-specific fields from markdown
  // Returns Partial<TEntity> as core fields come from database
  fromMarkdown(markdown: string): Partial<TEntity>;

  // Extract metadata from entity for search/filtering - now strongly typed
  extractMetadata(entity: TEntity): TMetadata;

  /**
   * What the entity is called where it is shown, when its title lives
   * somewhere other than a metadata title (a body heading, say).
   */
  displayTitle?(entity: TEntity): string | undefined;

  // Parse frontmatter metadata from markdown
  parseFrontMatter<TFrontmatter>(
    markdown: string,
    schema: { parse(data: unknown): TFrontmatter },
  ): TFrontmatter;

  // Generate frontmatter for markdown
  generateFrontMatter(entity: TEntity): string;

  /**
   * Optional: groups of header keys that stand for one another across a
   * type's stored forms (a nested `source` and its flat `sourceRef` and
   * `sourceLabel`): a write that states one group's keys in place of
   * another's puts them where the replaced document held those.
   */
  headerKeyPlaces?: readonly (readonly string[])[];

  /**
   * Optional: header keys the type's next stored form states in its body
   * (docs/external-plugin-authoring.md, The stored format). Once the store writes that form, a key
   * a file states in its header is never carried back into the header,
   * even where a frontmatter extension names it.
   */
  bodyFieldKeys?: readonly string[];

  /**
   * Optional: the body fields an editor edits beside the header, as it
   * presents them: fields the stored form keeps in its body that are
   * fields, not writing. Each is among bodyFieldKeys, and the type's own
   * reading and writing of a document moves them between it and metadata,
   * unless documentBodyFields states how they are read and written.
   */
  bodyFieldsSchema?: z.ZodObject<z.ZodRawShape>;

  /**
   * Optional: how bodyFieldsSchema's fields are read from a stored document
   * and written into one, for a type whose metadata does not hold them (one
   * read as its stored document, its metadata only what it indexes).
   * Without it they are metadata fields, moved by the type's own reading
   * and writing.
   */
  documentBodyFields?: {
    read(document: string): Record<string, unknown>;
    write(document: string, values: Record<string, unknown>): string;
  };

  /** Optional: Zod schema for frontmatter fields. Used by Studio config generation. */
  frontmatterSchema?: z.ZodObject<z.ZodRawShape>;

  /**
   * Optional: the frontmatter fields the type writes itself, when they are
   * more than the frontmatter it presents: a declared type whose metadata
   * holds fields its class kept out of the file presents the class's
   * header, and still writes, or leaves out, every field its metadata
   * names. The serializer keeps from the source only fields neither names.
   */
  writtenFrontmatterSchema?: z.ZodObject<z.ZodRawShape>;

  /**
   * Optional: the header an earlier release wrote, for a type that presents
   * a key flat which an older file states as an object. The type reads the
   * value there, though the header it presents now refuses it.
   */
  earlierFrontmatterSchema?: z.ZodObject<z.ZodRawShape>;
  /**
   * The header is what a codec writes, not a schema the type states: the
   * registry cannot check it when the type registers, so each write is
   * checked instead.
   */
  headerWrittenByCodec?: boolean;

  /**
   * Optional: fields a creator may state that the type does not store, such
   * as where a deck's slides break. The brain's create tool takes them with
   * the editable fields; nothing updates them.
   */
  createFieldsSchema?: z.ZodObject<z.ZodRawShape>;

  /** Optional: Declares this entity type is a singleton (one file, e.g., identity/identity.md). Used by Studio to generate files collection. */
  isSingleton?: boolean;

  /** Optional: Whether this entity has a free-form markdown body below frontmatter. Defaults to true. When false, Studio omits the body widget. */
  hasBody?: boolean;

  /**
   * Optional: what the type's body takes at each of its headings, for a type
   * that reads its body as fields. Words no field holds are refused on every
   * write, whether or not a type states it; this says where they can go.
   */
  bodyShape?: BodyShape;

  /** Returns a markdown body template with section headings for this entity type. Empty string for free-form entities. */
  getBodyTemplate(): string;

  /** Optional: Declares that this entity type supports cover images via coverImageId in frontmatter */
  supportsCoverImage?: boolean;

  /**
   * Optional: the type's metadata is its frontmatter. Reads hand back the
   * body as `content` and the decoded frontmatter as `metadata`, so
   * frontmatter an update carries in its content is a write — a cover or a
   * social card recorded by id — and the metadata follows it.
   */
  metadataFromFrontmatter?: boolean;

  /**
   * Optional, with `metadataFromFrontmatter`: reads hand back the stored
   * document as `content`, its header included, not the body alone. What
   * such a type is handed to write is that document.
   */
  contentIsDocument?: boolean;

  /**
   * Optional: the `metadata.status` values that count as published for
   * `publishedOnly` queries (production site builds). Declaring this makes the
   * list exact — entities without a status are NOT published. When absent, the
   * default lifecycle semantics apply: status `published`, `active`, or no
   * status at all.
   */
  publishedStatuses?: string[];

  /**
   * Optional: the `metadata.status` values that do NOT count as published,
   * for a type whose records are published unless they are, such as a
   * document still rendering or one that failed. Every other status, and no
   * status at all, counts as published. `publishedStatuses` wins when both
   * are declared.
   */
  unpublishedStatuses?: string[];

  /**
   * Optional: the type is found by the text read from its stored file, not
   * by its content, which for an asset-backed type is the file's reference.
   * Only an asset-backed type declares it.
   */
  readText?: EntityTextReader;

  /**
   * Optional: how a record reads to a person it is shared with. Ordinary
   * content needs no declaration; a type whose records must never be shared
   * says why.
   */
  reader?: EntityReaderDeclaration;

  /** Optional: Extract coverImageId from entity content/frontmatter */
  getCoverImageId?(entity: TEntity): string | undefined;

  /**
   * Optional: titles for the folders a nested id stands in, one per segment
   * above its own, outermost first; undefined where the entity does not know
   * a folder's title. A book section names its parts by its headings.
   */
  getFolderTitles?(entity: Pick<TEntity, "content">): Array<string | undefined>;

  /**
   * Optional: build the markdown content and metadata for a queued-generation stub.
   * When undefined, this entity type does not support prompt-based queued creation
   * via system_create; the tool will reject the call rather than silently degrade.
   * The returned metadata must satisfy this entity's metadata schema (with
   * status set to "generating"); central code only stamps id/timestamps/visibility.
   */
  buildStub?(input: { id: string; title: string }): {
    content: string;
    metadata: TMetadata;
  };
}
