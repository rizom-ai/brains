import {
  generateFrontmatter,
  generateMarkdownWithFrontmatter,
  layFrontmatterOverDocument,
  nestedHeaderValueKeys,
  parseMarkdownWithFrontmatter,
  type EntityAdapter,
} from "@brains/entity-service";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import { isPlainRecord } from "@brains/utils/predicates";
import { z } from "@brains/utils/zod";
import {
  bodyTemplateOf,
  folderTitlesOf,
  frontmatterSchemaOf,
  publishedStatusesOf,
  recordDisplayTitleOf,
  restatedMetadataOf,
  unpublishedStatusesOf,
} from "./entity-definition-marks";
import {
  decodesWholeDocument,
  encodesWholeDocument,
  readsAsWritten,
  storedFormsOf,
  type DocumentBodyFields,
} from "./stored-document-codecs";
import { currentMetadata, entitySchema } from "./entity-schema";
import type {
  AnyEntityDefinition,
  EntityOf,
} from "./entity-definition-contract";

/**
 * How a declared entity type is stored and read: the adapter the entity
 * service is handed for it, built from the definition alone.
 */

const rawFrontmatterSchema = z.record(z.string(), z.unknown());

function encodeParts(
  definition: AnyEntityDefinition,
  input: {
    readonly content: string;
    readonly metadata: Record<string, unknown>;
  },
): { readonly content: string; readonly frontmatter: Record<string, unknown> } {
  const encode = definition.markdown?.encode;
  if (!encode) return { content: input.content, frontmatter: input.metadata };
  const encoded = encode({
    content: input.content,
    metadata: definition.metadata.parse(
      currentMetadata(definition, input.metadata),
    ),
  });
  // A markdown file's header is flat; a YAML file's may nest.
  if (definition.config?.storage !== "yaml") {
    const nested = nestedHeaderValueKeys(encoded.frontmatter);
    if (nested.length > 0) {
      throw new Error(
        `${definition.type}'s codec wrote a header that nests ${nested.join(", ")}; a markdown header holds scalars and lists of scalars, and nested copy belongs in the body`,
      );
    }
  }
  return encoded;
}

export function encodeEntityMarkdown(
  definition: AnyEntityDefinition,
  input: {
    readonly content: string;
    readonly metadata: Record<string, unknown>;
  },
): string {
  const encoded = encodeParts(definition, input);
  // A codec encodes a body, written as it is under the header; a stored
  // document's codec encodes the document, which keeps its own header.
  return encodesWholeDocument(definition.markdown)
    ? layFrontmatterOverDocument(encoded.content, encoded.frontmatter)
    : generateMarkdownWithFrontmatter(encoded.content, encoded.frontmatter);
}

/**
 * The body a type writes for content handed to it: a body as it is, and a
 * whole document's body as the type reads it, so a field its old files kept
 * in frontmatter and its reading moves into the body is written there, as
 * its class's adapter rewrote it. A document whose header the type refuses
 * keeps its body as written: its metadata was decoded, or refused, already.
 */
function bodyAsRead(definition: AnyEntityDefinition, content: string): string {
  const document = readMarkdownFrontmatter(content);
  // An empty header states nothing to decode; the body under it is the body.
  if (!isPlainRecord(document.data) || Object.keys(document.data).length === 0)
    return document.content;
  if (!definition.markdown) return document.content;
  try {
    return definition.markdown.decode({
      content: document.content,
      frontmatter: document.data,
    }).content;
  } catch {
    // Writing never fails on a header the read path has already judged.
    return document.content;
  }
}

/**
 * A stored document read as written (storedDocumentCodec's readAsWritten):
 * the stored bytes as its content, and metadata derived from its header
 * when the header parses.
 */
function readAsWritten(
  definition: AnyEntityDefinition,
  markdown: string,
): Partial<EntityOf<AnyEntityDefinition>> {
  const header = readableHeader(markdown);
  const metadata =
    header && definition.markdown
      ? definition.markdown.decode(header).metadata
      : {};
  return {
    ...(definition.singleton === true && { id: definition.type }),
    content: markdown,
    metadata: definition.metadata.parse(currentMetadata(definition, metadata)),
  };
}

/** A document's header and body; none when its header does not parse. */
function readableHeader(
  markdown: string,
): { content: string; frontmatter: Record<string, unknown> } | undefined {
  try {
    const parsed = parseMarkdownWithFrontmatter(markdown, rawFrontmatterSchema);
    return { content: parsed.content, frontmatter: parsed.metadata };
  } catch {
    // A header that does not parse still reads, as written and with no
    // metadata, so an editor can show the document for repair; a write
    // refuses it as before.
    return undefined;
  }
}

/**
 * A stored-document codec's body fields over a whole document: read from
 * the body under its header, and written there under the header it has.
 */
function documentBodyFieldsOf(
  fields: DocumentBodyFields,
): NonNullable<DeclaredAdapter["documentBodyFields"]> {
  const parts = (document: string): { header: unknown; body: string } => {
    const read = readMarkdownFrontmatter(document);
    return { header: read.data, body: read.content };
  };
  return {
    read: (document) => fields.read(parts(document).body),
    write: (document, values): string => {
      const { header, body } = parts(document);
      return generateMarkdownWithFrontmatter(
        fields.write(body, values),
        isPlainRecord(header) ? header : {},
      );
    },
  };
}

export type DeclaredAdapter = EntityAdapter<
  EntityOf<AnyEntityDefinition>,
  Record<string, unknown>
>;

/** How a text type's record is its markdown: its metadata is its frontmatter. */
function markdownStorage(
  definition: AnyEntityDefinition,
): Pick<
  DeclaredAdapter,
  | "frontmatterSchema"
  | "writtenFrontmatterSchema"
  | "earlierFrontmatterSchema"
  | "toMarkdown"
  | "fromMarkdown"
  | "parseFrontMatter"
  | "generateFrontMatter"
  | "metadataFromFrontmatter"
  | "contentIsDocument"
  | "headerKeyPlaces"
  | "bodyFieldKeys"
  | "bodyFieldsSchema"
  | "documentBodyFields"
  | "headerWrittenByCodec"
  | "bodyShape"
> {
  // A type that reads the old stored form as well states the header it
  // writes and the old form's.
  const forms = storedFormsOf(definition.markdown);
  const header = forms?.header;
  const oldHeader = forms?.oldHeader;
  return {
    // The header the type writes, the header its class declared when it
    // states one, else its metadata.
    frontmatterSchema:
      header ?? frontmatterSchemaOf(definition) ?? definition.metadata,
    // A plain codec writes a header no schema states: each write is checked.
    ...(definition.markdown &&
      !header &&
      !frontmatterSchemaOf(definition) && { headerWrittenByCodec: true }),
    // What it writes is every field its metadata names and, for a type
    // that reads the old stored form as well, every key of the header it
    // writes and of the old form's, so rewriting an old file leaves none of
    // the old keys behind. A header field none of them names is the file's
    // own, which the serializer keeps from the document written, as a
    // stored-document class kept it.
    ...(header || oldHeader
      ? {
          // From the shapes: a refined schema cannot be extended.
          writtenFrontmatterSchema: z.object({
            ...definition.metadata.shape,
            ...oldHeader?.shape,
            ...header?.shape,
          }),
          earlierFrontmatterSchema: z.object({
            ...definition.metadata.shape,
            ...oldHeader?.shape,
          }),
        }
      : frontmatterSchemaOf(definition) && {
          writtenFrontmatterSchema: definition.metadata,
        }),
    // A whole document handed in, as an import or an editor writes one, had
    // its frontmatter decoded into the metadata already: the type writes the
    // body under its own frontmatter, in its own order, as an entity plugin
    // class's adapter did, and the serializer keeps after it the frontmatter
    // the type does not write.
    toMarkdown(entity): string {
      return encodeEntityMarkdown(definition, {
        ...entity,
        content: bodyAsRead(definition, entity.content),
      });
    },
    fromMarkdown(markdown): Partial<EntityOf<AnyEntityDefinition>> {
      if (readsAsWritten(definition.markdown))
        return readAsWritten(definition, markdown);
      const parsed = parseMarkdownWithFrontmatter(
        markdown,
        rawFrontmatterSchema,
      );
      const decoded = definition.markdown
        ? definition.markdown.decode({
            content: parsed.content,
            frontmatter: parsed.metadata,
          })
        : { content: parsed.content, metadata: parsed.metadata };
      return {
        // A singleton's document is its one record, whose id is the type,
        // as a class adapter read it; a writer that names none, such as
        // Studio creating a missing one, creates it there.
        ...(definition.singleton === true && { id: definition.type }),
        content: decoded.content,
        metadata: definition.metadata.parse(
          currentMetadata(definition, decoded.metadata),
        ),
      };
    },
    parseFrontMatter: (markdown, schemaToParse) =>
      parseMarkdownWithFrontmatter(markdown, schemaToParse).metadata,
    generateFrontMatter(entity): string {
      return generateFrontmatter(encodeParts(definition, entity).frontmatter);
    },
    // Metadata is the frontmatter, decoded by fromMarkdown, so a frontmatter
    // write on an update carries into metadata.
    metadataFromFrontmatter: true,
    ...(decodesWholeDocument(definition.markdown) && {
      contentIsDocument: true,
    }),
    ...(forms?.shape && { bodyShape: forms.shape }),
    ...(forms?.places && { headerKeyPlaces: forms.places }),
    ...(forms?.bodyFields && { bodyFieldKeys: forms.bodyFields }),
    ...(forms?.bodyFieldsSchema && {
      bodyFieldsSchema: forms.bodyFieldsSchema,
    }),
    ...(forms?.documentBodyFields && {
      documentBodyFields: documentBodyFieldsOf(forms.documentBodyFields),
    }),
  };
}

/**
 * How a binary type's record is its content: stored unchanged, with no
 * frontmatter, its metadata kept beside it. Decoding says what the bytes
 * say, which an import merges with the metadata handed beside the file; the
 * schema checks the record when it is stored.
 */
function binaryStorage(
  definition: AnyEntityDefinition,
): Pick<
  DeclaredAdapter,
  "toMarkdown" | "fromMarkdown" | "parseFrontMatter" | "generateFrontMatter"
> {
  return {
    toMarkdown: (entity): string => entity.content,
    fromMarkdown(content): Partial<EntityOf<AnyEntityDefinition>> {
      const decoded = definition.markdown?.decode({ content, frontmatter: {} });
      const entityType = definition.type;
      if (!decoded) return { entityType, content };
      // Bytes that say nothing leave the metadata to what is handed beside
      // them, as an adapter that recovers none returns none.
      const said = { ...decoded.metadata };
      return Object.keys(said).length > 0
        ? { entityType, content: decoded.content, metadata: said }
        : { entityType, content: decoded.content };
    },
    parseFrontMatter: (_content, schemaToParse) => schemaToParse.parse({}),
    generateFrontMatter: (): string => "",
  };
}

/** The statuses a published-only read publishes, left off when undeclared. */
function publishedStatusesAdapter(
  definition: AnyEntityDefinition,
): Pick<DeclaredAdapter, "publishedStatuses" | "unpublishedStatuses"> {
  const statuses = publishedStatusesOf(definition);
  const withheld = unpublishedStatusesOf(definition);
  return {
    ...(statuses && { publishedStatuses: [...statuses] }),
    ...(withheld && { unpublishedStatuses: [...withheld] }),
  };
}

/** A type's folder titles, left off when it names none. */
function folderTitlesAdapter(
  definition: AnyEntityDefinition,
): Pick<DeclaredAdapter, "getFolderTitles"> {
  const titles = folderTitlesOf(definition);
  return titles ? { getFolderTitles: titles } : {};
}

export function entityAdapter(
  definition: AnyEntityDefinition,
): DeclaredAdapter {
  const schema = entitySchema(definition);
  const stub = definition.stub;
  return {
    entityType: definition.type,
    purpose: definition.purpose,
    schema,
    ...(definition.config?.binaryStorage === undefined
      ? markdownStorage(definition)
      : binaryStorage(definition)),
    // A first-party type that restates its metadata stores it as the
    // document it wrote states it.
    extractMetadata: (entity) =>
      restatedMetadataOf(definition)?.(entity.metadata) ?? entity.metadata,
    getBodyTemplate: () => bodyTemplateOf(definition),
    ...folderTitlesAdapter(definition),
    // Left off when undeclared: system_generate reads its absence as "this
    // type does not support queued generation" and says so.
    ...(stub && {
      buildStub: (input: {
        id: string;
        title: string;
      }): { content: string; metadata: Record<string, unknown> } => {
        const built = stub(input);
        return { content: built.content, metadata: { ...built.metadata } };
      },
    }),
    // Each flag is left off when undeclared: a type that never declared one
    // reads the same as a type written before the flag existed.
    ...(definition.singleton === true && { isSingleton: true }),
    ...(definition.hasBody !== undefined && { hasBody: definition.hasBody }),
    ...(definition.reader && { reader: definition.reader }),
    ...publishedStatusesAdapter(definition),
    ...(definition.coverImage === true && { supportsCoverImage: true }),
    ...(definition.create?.fields && {
      createFieldsSchema: definition.create.fields,
    }),
    ...displayTitleAdapter(definition),
    ...readTextAdapter(definition),
  };
}

/**
 * A type found by its file's text: which records are, judged by their
 * current metadata, and how the file is read. A record whose metadata the
 * schema refuses is not read.
 */
function readTextAdapter(
  definition: AnyEntityDefinition,
): Pick<DeclaredAdapter, "readText"> {
  const declared = definition.readText;
  if (!declared) return {};
  return {
    readText: {
      appliesTo: (metadata): boolean => {
        if (!declared.appliesTo) return true;
        const parsed = definition.metadata.safeParse(
          currentMetadata(definition, metadata),
        );
        return parsed.success && declared.appliesTo(parsed.data);
      },
      read: (bytes) => declared.read(bytes),
    },
  };
}

/** A type's display title, from the whole record or its content and metadata. */
function displayTitleAdapter(
  definition: AnyEntityDefinition,
): Pick<DeclaredAdapter, "displayTitle"> {
  const recordTitle = recordDisplayTitleOf(definition);
  if (recordTitle)
    return {
      displayTitle: (entity): string | undefined =>
        recordTitle(entity, currentMetadata(definition, entity.metadata)),
    };
  return definition.displayTitle
    ? {
        displayTitle: (entity): string | undefined =>
          displayTitle(definition, entity),
      }
    : {};
}

/**
 * The declared label for a stored record. Metadata the schema refuses gets
 * no label rather than an error, so one bad record cannot break a listing;
 * the caller falls back to the record's own title or id.
 */
function displayTitle(
  definition: AnyEntityDefinition,
  entity: { readonly content: string; readonly metadata: unknown },
): string | undefined {
  const metadata = definition.metadata.safeParse(
    currentMetadata(definition, entity.metadata),
  );
  return metadata.success
    ? definition.displayTitle?.({
        content: entity.content,
        metadata: metadata.data,
      })
    : undefined;
}
