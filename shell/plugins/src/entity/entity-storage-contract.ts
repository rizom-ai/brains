import type { FileText } from "@brains/entity-service";
import type { z } from "@brains/utils/zod";
import type { SchemaValue } from "../internal/schema-value";

/**
 * How a type's records are stored: their visibility and metadata, the codec
 * of their document, the text read from an asset-backed file, and the
 * default a type seeds before anyone authors one.
 */

export type EntityVisibility = "public" | "shared" | "restricted";
export type EntityMetadataSchema = z.ZodObject<z.ZodRawShape>;

/**
 * Metadata a definition writes — a seed, a stub, a decoded document, a
 * create or a generation result: the schema's input, also accepted
 * read-only, so that with `defineEntity` taking its schema as a `const`
 * parameter a literal written inline keeps its literal type.
 */
export type EntityMetadataInput<TMetadataSchema extends EntityMetadataSchema> =
  SchemaValue<TMetadataSchema>;

export interface EntityMarkdownDocument<TMetadata> {
  readonly content: string;
  readonly metadata: TMetadata;
}

export interface EncodedEntityMarkdown {
  readonly content: string;
  readonly frontmatter: Record<string, unknown>;
}

/**
 * How a type's stored document maps to its record. A text type's document
 * is markdown: `decode` reads its body and frontmatter into the record, and
 * `encode` writes them back; omitted, the metadata is the frontmatter. A
 * type that declares `binaryStorage` stores its content unchanged, with no
 * frontmatter: its metadata is kept beside the content, `decode` is handed
 * the content alone and says what the content itself says, and `encode` is
 * not used.
 *
 * A text type's decoded metadata is checked against its schema as it is
 * decoded. A binary type's may be partial, what the bytes say: an import
 * merges it with the metadata handed beside the file, and the schema checks
 * the record when it is stored.
 */
export interface EntityMarkdownCodec<
  TMetadataSchema extends EntityMetadataSchema,
> {
  decode(input: {
    readonly content: string;
    readonly frontmatter: Readonly<Record<string, unknown>>;
  }): EntityMarkdownDocument<
    EntityMetadataInput<TMetadataSchema> | Partial<z.input<TMetadataSchema>>
  >;
  encode?(
    input: EntityMarkdownDocument<z.output<TMetadataSchema>>,
  ): EncodedEntityMarkdown;
}

/**
 * Lifecycle moments a seed may attach to, named rather than given as
 * channel strings so the public surface never names an internal channel.
 *
 * `startup-content-settled` fires once startup content is in place: after a
 * pending initial sync succeeded, or at boot when none was pending. It is
 * the only safe point to write a default, since seeding earlier could race
 * synced content and resurrect something deleted upstream. After a failed
 * sync it does not fire, so a default is never exported over unimported files.
 */
export type EntitySeedTrigger = "startup-content-settled";

/**
 * A default entity the brain should hold before anyone authors one, such
 * as a house style guide.
 *
 * Seeding is create-if-absent: an entity with this id, at any visibility,
 * is never overwritten, so a seed cannot clobber authored content.
 */
export interface EntitySeedDefinition<
  TMetadataSchema extends EntityMetadataSchema,
> {
  readonly on: EntitySeedTrigger;
  readonly id: string;
  /** Lazy, so the default is only built when it is actually needed. */
  readonly content: () => string;
  readonly metadata?: EntityMetadataInput<TMetadataSchema> | undefined;
}

/** How an asset-backed type's file is read for search and Chat. */
export interface EntityReadTextDeclaration<
  TMetadataSchema extends EntityMetadataSchema = EntityMetadataSchema,
> {
  /** Which records are found by their file's text; without it, every one. */
  appliesTo?(metadata: z.output<TMetadataSchema>): boolean;
  /**
   * Read the file's text, up to a limit the type sets. A file with no text
   * layer reads as `no-text`; bytes it cannot read throw, saying why.
   */
  read(bytes: Uint8Array): Promise<FileText>;
}
