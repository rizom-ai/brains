import { bodyFields, type FieldMapping } from "@brains/content-formatters";
export { leadAndSections } from "@brains/content-formatters";
import { generateMarkdownWithFrontmatter } from "@brains/entity-service";
import { UnreadFieldError, type BodyShape } from "@brains/utils/unkept-text";
import { z } from "@brains/utils/zod";
import type {
  EncodedEntityMarkdown,
  EntityMarkdownCodec,
  EntityMetadataSchema,
} from "./entity-storage-contract";

/**
 * The codecs of first-party types whose stored document is not their
 * metadata over a body: a stored document read whole, two stored forms
 * read, and header fields stated in the body.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-entity-runtime).
 */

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
 * The fields a type read as its stored document keeps in its body, for a
 * type whose metadata does not hold them: the schema an editor presents
 * them by, and how they are read from a document's body and written into it.
 */
export interface DocumentBodyFields {
  readonly schema: z.ZodObject;
  /** Their values in a stored body. */
  read(body: string): Record<string, unknown>;
  /** The body with these values, written as the type writes it. */
  write(body: string, values: Readonly<Record<string, unknown>>): string;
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
 * `bodyFields` states the fields its body holds, which an editor presents
 * beside the header in place of the body as text.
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
  readonly bodyFields?: DocumentBodyFields | undefined;
  /** What the body takes, and what of it is its layout's (storedFormCodec's). */
  readonly shape?: BodyShape | undefined;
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
  if (options.bodyFields || options.shape)
    storedForms.set(codec, {
      bodyFieldsSchema: options.bodyFields?.schema,
      documentBodyFields: options.bodyFields,
      shape: options.shape,
    });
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
  /** How the body fields are read and written, when they are not metadata. */
  readonly documentBodyFields?: DocumentBodyFields | undefined;
  readonly shape?: BodyShape | undefined;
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
  /**
   * What the body takes at each of its headings, for a body read as fields:
   * what a person is told whose text none of them holds.
   */
  readonly shape?: BodyShape;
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
    shape: options.shape,
  });
  if (options.readAsWritten === true) readAsWrittenCodecs.add(codec);
  return codec;
}

/**
 * What a codec states about the two stored forms it reads, if it reads two,
 * and about the fields its body holds.
 */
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
      try {
        return {
          content: authored(read.lead),
          // A stated old header reads first, its defaults filled.
          metadata: metadata.parse(
            options.header ? options.header.parse(read.header) : read.header,
          ),
        };
      } catch (error) {
        // A field the type needs is missing because its section holds text
        // that has no place there: that is what its author can mend.
        throw read.unread ? new UnreadFieldError(read.unread, error) : error;
      }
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
    shape: fields.shape,
  });
}
