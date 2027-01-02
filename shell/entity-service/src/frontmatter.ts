import {
  generateMarkdown,
  headerlessDocument,
  mergeMarkdownFrontmatter,
  readMarkdownFrontmatter,
  withoutBlankEdges,
} from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import { objectKeys } from "@brains/utils/object-keys";
import { isPlainRecord } from "@brains/utils/predicates";
import {
  entityGroupsSchema,
  readFromBrains,
  type BaseEntity,
  type ContentVisibility,
  type EntityContentForm,
} from "@brains/contracts";

/**
 * Configuration for frontmatter handling
 */
export interface FrontmatterConfig<T extends BaseEntity> {
  /**
   * Fields to explicitly include in frontmatter
   * If not specified, includes all non-system fields
   */
  includeFields?: (keyof T)[];

  /**
   * Fields to exclude from frontmatter
   * By default excludes: id, entityType, content, created, updated
   */
  excludeFields?: (keyof T)[];

  /**
   * Custom serializers for complex fields
   */
  customSerializers?: {
    [K in keyof T]?: (value: T[K]) => unknown;
  };
}

export interface FrontmatterValidationSchema<T> {
  parse(data: unknown): T;
}

/**
 * The fields the entity service owns on every entity, never a type's own
 * metadata. Of these only `visibility`, `groups` and `fromBrains` are
 * written into stored frontmatter.
 */
export const ENTITY_SYSTEM_FIELDS: readonly (keyof BaseEntity)[] = [
  "id",
  "entityType",
  "content",
  "contentHash",
  "created",
  "updated",
  "visibility",
  "groups",
  "fromBrains",
  "createdBy",
  "updatedBy",
];

/**
 * Extract metadata fields from an entity for frontmatter
 * Returns only non-system fields by default
 */
export function extractMetadata<T extends BaseEntity>(
  entity: T,
  config?: FrontmatterConfig<T>,
): Record<string, unknown> {
  const { includeFields, excludeFields = [], customSerializers } = config ?? {};
  const excludedFieldNames = new Set<string>([
    ...ENTITY_SYSTEM_FIELDS.map(String),
    ...excludeFields.map(String),
  ]);

  const metadata: Record<string, unknown> = {};

  // Get all fields from the entity
  const allFields = objectKeys(entity);

  // Determine which fields to include
  let fieldsToProcess: Array<keyof T & string>;
  if (includeFields) {
    // If includeFields is specified, only include those
    fieldsToProcess = includeFields
      .filter((field) => typeof field === "string")
      .filter((field) => !excludedFieldNames.has(field));
  } else {
    // Otherwise include all fields except excluded ones
    fieldsToProcess = allFields.filter(
      (field) => !excludedFieldNames.has(String(field)),
    );
  }

  // Process each field
  for (const field of fieldsToProcess) {
    const value = entity[field];

    // Skip undefined values
    if (value === undefined) {
      continue;
    }

    // Use custom serializer if available
    if (customSerializers && field in customSerializers) {
      const serializer = customSerializers[field];
      if (serializer) {
        metadata[field] = serializer(value);
      }
    } else {
      metadata[field] = value;
    }
  }

  return metadata;
}

// null is dropped alongside undefined. Schemas model an absent value as
// `.nullable().default(null)` to keep section content JSON-serializable, so
// parsing a file that simply omits a key yields an explicit null. Writing
// that back would grow `key: null` lines in hand-authored markdown on every
// sync, so absence has to round-trip as absence.
function statedFields(
  metadata: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(metadata).filter(([, v]) => v !== undefined && v !== null),
  );
}

/**
 * Generate markdown with frontmatter from a body and metadata. The body is
 * written as given, never read for a header of its own; a whole document
 * goes through `layFrontmatterOverDocument`.
 */
export function generateMarkdownWithFrontmatter(
  content: string,
  metadata: Record<string, unknown>,
): string {
  const cleaned = statedFields(metadata);

  // Checked after cleaning: metadata consisting only of absent values must
  // produce bare content, not an empty frontmatter block, unless the body
  // opens with a rule that would otherwise read as the header's.
  if (Object.keys(cleaned).length === 0) {
    return headerlessDocument(content);
  }

  return generateMarkdown(cleaned, content);
}

/**
 * A whole document with the metadata laid over the header it states, above
 * its own body: the write of a type whose content is its stored document.
 */
export function layFrontmatterOverDocument(
  document: string,
  metadata: Record<string, unknown>,
): string {
  const cleaned = statedFields(metadata);
  return Object.keys(cleaned).length === 0
    ? document
    : mergeMarkdownFrontmatter(cleaned, document);
}

/**
 * Helper to convert all Date objects to ISO strings recursively
 */
export function convertDatesToStrings(obj: unknown): unknown {
  if (obj instanceof Date) {
    return obj.toISOString();
  }
  if (Array.isArray(obj)) {
    return obj.map(convertDatesToStrings);
  }
  if (obj !== null && typeof obj === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      result[key] = convertDatesToStrings(value);
    }
    return result;
  }
  return obj;
}

/**
 * Parse markdown with frontmatter into content and metadata
 */
export function parseMarkdownWithFrontmatter<T>(
  markdown: string,
  schema: FrontmatterValidationSchema<T>,
  _options?: { cache?: boolean },
): {
  content: string;
  metadata: T;
} {
  // The shared reader retains no documents or mutable parsed objects.
  const { content, data } = readMarkdownFrontmatter(markdown);

  // Convert all Date objects to strings before parsing with Zod
  const normalizedData = convertDatesToStrings(data);

  return {
    content: withoutBlankEdges(content),
    metadata: schema.parse(normalizedData),
  };
}

const titledFrontmatterSchema = z.object({ title: z.string().optional() });

/**
 * An entity's own name: its metadata title, else, for content held as a
 * document, the title in its frontmatter, as on types that keep metadata
 * empty; null when neither names it. Content held as a body states no
 * header, whatever it opens with: its fields are its metadata.
 */
export function entityTitle(
  entity: Pick<BaseEntity, "metadata" | "content">,
  form: EntityContentForm,
): string | null {
  const metadataTitle = entity.metadata["title"];
  if (typeof metadataTitle === "string") return metadataTitle;
  if (form === "body") return null;
  return (
    parseMarkdownWithFrontmatter(entity.content, titledFrontmatterSchema)
      .metadata.title ?? null
  );
}

/**
 * Generate frontmatter string from metadata
 */
export function generateFrontmatter(metadata: Record<string, unknown>): string {
  if (Object.keys(metadata).length === 0) {
    return "";
  }

  const fullMarkdown = generateMarkdown(metadata, "");

  // Extract just the frontmatter part
  const match = fullMarkdown.match(/^---\n[\s\S]*?\n---/);
  return match ? match[0] : "";
}

/**
 * Inverse of `applyVisibilityToMarkdown` and `applyGroupsToMarkdown` for the
 * adapter parse path: the export pipeline injects the system-owned
 * `visibility`, `groups` and `fromBrains` keys into a file's frontmatter, so
 * they must be removed again before a domain frontmatter schema validates — a strict adapter schema must accept its own
 * exported file on re-import. Module-internal: consumed by
 * `BaseEntityAdapter.parseFrontMatter`, not part of the package API.
 */
export function stripSystemFrontmatter(data: unknown): unknown {
  if (!isPlainRecord(data)) {
    return data;
  }
  const {
    visibility: _visibility,
    groups: _groups,
    fromBrains: _fromBrains,
    ...rest
  } = data;
  return rest;
}

const visibilityFrontmatterSchema = z.object({
  visibility: z
    .enum(["public", "shared", "restricted", "private"])
    .optional()
    .transform((value): ContentVisibility | undefined => {
      if (value === undefined) return undefined;
      return value === "private" ? "restricted" : value;
    }),
});

/**
 * Read the visibility a markdown file declares, or undefined when it declares
 * none.
 *
 * Absence must stay distinguishable from an explicit "public".
 * `applyVisibilityToMarkdown` omits the key entirely for public entities of
 * most types, so a file without it is the normal shape of exported content and
 * carries no opinion about visibility. Collapsing that to "public" makes every
 * merge over an existing entity a silent demotion.
 */
export function extractVisibilityFromMarkdown(
  markdown: string,
): ContentVisibility | undefined {
  const parsed = readMarkdownFrontmatter(markdown);
  return visibilityFrontmatterSchema.parse(parsed.data).visibility;
}

const groupsFrontmatterSchema = z.object({
  // A key left empty names nobody, as an empty list does.
  groups: z.preprocess(
    (value) => (value === null ? [] : value),
    entityGroupsSchema.optional(),
  ),
});

/**
 * Read the people groups a markdown file names, or undefined when it has no
 * such key: absence says nothing, an empty list says none. Reading a document
 * as an entity never returns them, so a writer that takes a document has to
 * ask here, and settle who may name a group.
 */
export function extractGroupsFromMarkdown(
  markdown: string,
): string[] | undefined {
  const parsed = readMarkdownFrontmatter(markdown);
  return groupsFrontmatterSchema.parse(parsed.data ?? {}).groups;
}

/**
 * Read the brains a markdown file says it was written from; none when it has
 * no such key. A file is all there is to say of it, so a writer that takes
 * one as the entry's whole state clears what the file no longer names.
 */
export function extractFromBrainsFromMarkdown(markdown: string): string[] {
  const { data } = readMarkdownFrontmatter(markdown);
  return readFromBrains(isPlainRecord(data) ? data["fromBrains"] : undefined);
}

function hasFrontmatterKey(markdown: string, key: string): boolean {
  const header = withoutBlankEdges(markdown).match(
    /^---\r?\n[\s\S]*?\r?\n---/,
  )?.[0];
  return header?.split(/\r?\n/u).some((line) => line.startsWith(key)) ?? false;
}

export function hasVisibilityFrontmatter(markdown: string): boolean {
  return hasFrontmatterKey(markdown, "visibility:");
}

/**
 * Write who may read a record into its document. Public is left out where a
 * document that says nothing is read as public. `starts` is where a new
 * record of its type starts: one that starts narrower states public too, or
 * a brain rebuilt from its files would close it.
 */
export function applyVisibilityToMarkdown(
  markdown: string,
  visibility: ContentVisibility,
  starts: ContentVisibility = "public",
): string {
  return withSystemKey(
    markdown,
    "visibility",
    visibility === "public" && starts === "public" ? undefined : visibility,
  );
}

/** Write the groups a record is kept for; the key goes when there are none. */
export function applyGroupsToMarkdown(
  markdown: string,
  groups: readonly string[],
): string {
  return withSystemKey(
    markdown,
    "groups",
    groups.length > 0 ? [...groups] : undefined,
  );
}

/** Write the brains an entry was written from; the key goes when there are none. */
export function applyFromBrainsToMarkdown(
  markdown: string,
  brains: readonly string[],
): string {
  return withSystemKey(
    markdown,
    "fromBrains",
    brains.length > 0 ? [...brains] : undefined,
  );
}

function withSystemKey(markdown: string, name: string, value: unknown): string {
  if (value === undefined && !hasFrontmatterKey(markdown, `${name}:`)) {
    return markdown;
  }

  const parsed = readMarkdownFrontmatter(markdown);
  if (parsed.data === null || parsed.data === undefined) {
    throw new TypeError("Cannot convert undefined or null to object");
  }
  const fields: [string, unknown][] = Object.entries(parsed.data);
  const frontmatter = Object.fromEntries(
    fields.filter(([key]) => key !== name),
  );

  if (value !== undefined) {
    frontmatter[name] = value;
  }

  // Only this key changes: the rest of the header stays as its author wrote
  // it, and the body keeps its first line's indentation.
  const body = withoutBlankEdges(parsed.content);
  return Object.keys(frontmatter).length === 0
    ? headerlessDocument(body)
    : generateMarkdown(frontmatter, body, { document: markdown });
}
