import {
  generateMarkdown,
  rewordedFields,
  headerlessDocument,
  readMarkdownFrontmatter,
} from "@brains/utils/markdown-frontmatter";
import { isRecord } from "@brains/utils/is-record";
import { z } from "@brains/utils/zod";
import { ENTITY_SYSTEM_FIELDS, convertDatesToStrings } from "./frontmatter";
import { nestedHeaderKeys, nestedHeaderValueKeys } from "./flat-header";
import type { FrontmatterSchema } from "./types";

const recordSchema = z.record(z.string(), z.unknown());
const policyKeys: ReadonlySet<string> = new Set(ENTITY_SYSTEM_FIELDS);
/** The system fields the record writes into a header itself. */
const recordWrittenKeys: ReadonlySet<string> = new Set([
  "visibility",
  "groups",
  "fromBrains",
]);

/** The record's dates, which a file may state. */
const recordDates: ReadonlySet<string> = new Set(["created", "updated"]);

/** The header schemas a type states: the one it presents, and what else it writes and reads. */
export interface HeaderSchemas {
  readonly frontmatterSchema?: FrontmatterSchema | undefined;
  readonly writtenFrontmatterSchema?: FrontmatterSchema | undefined;
  readonly earlierFrontmatterSchema?: FrontmatterSchema | undefined;
}

/** Whether a property is one its author left empty. */
export function isEmptyProperty(value: unknown): boolean {
  return (
    value === null ||
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === "string" && value.trim() === "")
  );
}

/**
 * Whether a field a type presents says nothing the type reads: a value it
 * accepts in no form, as `status: done` is for a note, or a property its
 * author left empty.
 */
export function isUnreadField(
  schemas: HeaderSchemas,
  key: string,
  value: unknown,
): boolean {
  const presented = schemas.frontmatterSchema?.shape ?? {};
  if (!Object.hasOwn(presented, key)) return false;
  if (isEmptyProperty(value)) return true;
  const text = convertDatesToStrings(value);
  const fields = [
    presented,
    schemas.writtenFrontmatterSchema?.shape,
    schemas.earlierFrontmatterSchema?.shape,
  ].flatMap((shape) => {
    const field: unknown = shape?.[key];
    return field instanceof z.ZodType ? [field] : [];
  });
  // An object where the type holds one is the form an older release wrote,
  // which the type reads, whatever its schemas say of it now.
  if (nestedHeaderValueKeys({ [key]: value }).length > 0)
    return fields.every(
      (field) => nestedHeaderKeys(z.object({ [key]: field })).length === 0,
    );
  return fields.every((field) => !field.safeParse(text).success);
}

/** How a registered field whose stored value fails its own schema is treated. */
export type InvalidFieldPolicy = "reject" | "omit";

/** Projection is derived from source, never from a caller's cached metadata. */
export function projectFrontmatterExtensions(
  source: Record<string, unknown>,
  metadata: Record<string, unknown>,
  extensions: readonly FrontmatterSchema[],
  invalid: InvalidFieldPolicy = "reject",
): Record<string, unknown> {
  if (extensions.length === 0) return metadata;
  const projected = { ...metadata };
  for (const extension of extensions) {
    const keys = Object.keys(extension.shape);
    const input = Object.fromEntries(
      keys
        .filter((key) => Object.hasOwn(source, key))
        .map((key) => [key, source[key]]),
    );
    // Parse the whole extension, including cross-field refinements. Only this
    // extension's own keys are read, so another field's error never lands here.
    const result = extension.safeParse(input);
    if (!result.success && invalid === "reject") throw result.error;
    for (const key of keys) {
      delete projected[key];
      if (
        result.success &&
        Object.hasOwn(source, key) &&
        result.data[key] !== undefined &&
        !policyKeys.has(key)
      ) {
        projected[key] = result.data[key];
      }
    }
  }
  return projected;
}

/** Preserve unclaimed source fields even after their extension is disabled,
 * and, given the `schemas` the type states, a field it reads nothing from:
 * a person's file never loses a line to a value the type does not accept.
 * What a file states under another system field's name, such as the `id` a
 * vault gives its notes, is its author's text too; nothing reads it.
 * Export deliberately does not validate/repair malformed persisted values.
 */
export function preserveSourceFrontmatter(
  sourceContent: string,
  serializedContent: string,
  ownerSchema: FrontmatterSchema | undefined,
  extensions: readonly FrontmatterSchema[],
  groupingFields: readonly string[] = [],
  retiredFields: readonly string[] = [],
  schemas: HeaderSchemas = {},
): string {
  if (!ownerSchema) return serializedContent;
  // A nested path retires a key inside its object, never the object itself.
  const retired = new Set(retiredFields.filter((path) => !path.includes(".")));
  const source = readMarkdownFrontmatter(sourceContent);
  const serialized = readMarkdownFrontmatter(serializedContent);
  const sourceFields = recordSchema.parse(source.data);
  const serializedFields = recordSchema.parse(serialized.data);
  const extensionKeys = new Set([
    ...extensions.flatMap((schema) => Object.keys(schema.shape)),
    ...groupingFields,
  ]);
  const additions = Object.entries(sourceFields).filter(
    ([key, value]) =>
      !recordWrittenKeys.has(key) &&
      !retired.has(key) &&
      (!Object.hasOwn(ownerSchema.shape, key) ||
        extensionKeys.has(key) ||
        (!Object.hasOwn(serializedFields, key) &&
          isUnreadField(schemas, key, value))) &&
      (!Object.hasOwn(serializedFields, key) ||
        JSON.stringify(serializedFields[key]) !== JSON.stringify(value)),
  );
  const removals = [
    ...[...extensionKeys].filter(
      (key) =>
        !Object.hasOwn(sourceFields, key) &&
        Object.hasOwn(serializedFields, key),
    ),
    ...[...retired].filter((key) => Object.hasOwn(serializedFields, key)),
  ];
  const merged = { ...serializedFields };
  for (const key of removals) delete merged[key];
  // Text that YAML would say in other words stays as its author wrote it. A
  // record date given as a timestamp is written quoted.
  const reworded = rewordedFields(sourceContent);
  for (const [key, value] of additions)
    merged[key] =
      recordDates.has(key) && value instanceof Date && !reworded.has(key)
        ? value.toISOString()
        : value;
  // An object the type owns keeps a key inside it the type does not name,
  // as the top level keeps one: an author's `cta.subtitle` is not deleted
  // because the schema strips it on read.
  const nested = Object.entries(sourceFields).flatMap(([key, value]) => {
    const written = merged[key];
    const shape = Object.hasOwn(ownerSchema.shape, key)
      ? objectShapeOf(ownerSchema.shape[key])
      : undefined;
    if (!shape || !isRecord(value) || !isRecord(written)) return [];
    const kept = Object.entries(value).filter(
      ([inner]) =>
        !Object.hasOwn(shape, inner) && !Object.hasOwn(written, inner),
    );
    return kept.length > 0
      ? [[key, { ...written, ...Object.fromEntries(kept) }] as const]
      : [];
  });
  for (const [key, value] of nested) merged[key] = value;
  const result = dropFields(merged, retiredFields) ?? merged;
  if (
    additions.length === 0 &&
    removals.length === 0 &&
    nested.length === 0 &&
    result === merged
  )
    return serializedContent;
  // Unlike the domain formatter, preserve explicit null in unclaimed fields.
  const added = new Set(additions.map(([key]) => key));
  return Object.keys(result).length > 0
    ? generateMarkdown(result, serialized.content, {
        document: sourceContent,
        keepsText: (key) => added.has(key) && reworded.has(key),
      })
    : headerlessDocument(serialized.content);
}

/**
 * The shape of the object a field holds, through the optional, default and
 * nullable wrappers around it; none for a field that holds no object.
 */
export function objectShapeOf(
  schema: unknown,
): Readonly<Record<string, unknown>> | undefined {
  if (schema instanceof z.ZodObject) return schema.shape;
  if (!(schema instanceof z.ZodType)) return undefined;
  const inner: unknown = Reflect.get(schema._zod.def, "innerType");
  return inner === undefined ? undefined : objectShapeOf(inner);
}

/** Keys a type never writes: its retired and its translated fields. */
export function unwrittenFields(config: {
  retiredFields?: readonly string[] | undefined;
  translatedFields?: readonly string[] | undefined;
}): readonly string[] {
  return [...(config.retiredFields ?? []), ...(config.translatedFields ?? [])];
}

/**
 * The record without the given fields: a top-level key, or a key one level
 * down as `parent.key`. Undefined when the record holds none of them.
 */
export function dropFields(
  record: Record<string, unknown>,
  paths: readonly string[],
): Record<string, unknown> | undefined {
  const result = paths.reduce<Record<string, unknown>>((current, path) => {
    const [parent, key] = path.split(".", 2);
    if (parent === undefined || !Object.hasOwn(current, parent)) return current;
    if (key === undefined) {
      const { [parent]: _dropped, ...rest } = current;
      return rest;
    }
    const nested = current[parent];
    if (!isRecord(nested) || !Object.hasOwn(nested, key)) return current;
    const { [key]: _dropped, ...kept } = nested;
    return { ...current, [parent]: kept };
  }, record);
  return result === record ? undefined : result;
}

/** The fields a type guards that a write was not given leave to set. */
export function withheldFields(
  config: { guardedFields?: readonly string[] | undefined },
  options:
    { guardedFields?: readonly string[] | "all" | undefined } | undefined,
): readonly string[] {
  const given = options?.guardedFields ?? [];
  return given === "all"
    ? []
    : (config.guardedFields ?? []).filter((field) => !given.includes(field));
}

/** A record with these keys as another holds them: absent where it has none. */
function withKeysOf(
  record: Record<string, unknown>,
  keys: readonly string[],
  source: Record<string, unknown>,
): Record<string, unknown> | undefined {
  const changed = keys.filter(
    (key) => JSON.stringify(record[key]) !== JSON.stringify(source[key]),
  );
  if (changed.length === 0) return undefined;
  return Object.fromEntries(
    Object.entries({
      ...record,
      ...Object.fromEntries(changed.map((key) => [key, source[key]])),
    }).filter(([key, value]) => value !== undefined || !changed.includes(key)),
  );
}

/**
 * A written record with the given fields as the stored one has them, in its
 * metadata and in the header of its document: absent where nothing is stored.
 */
export function withStoredFields<
  T extends { content: string; metadata: Record<string, unknown> },
>(
  written: T,
  fields: readonly string[],
  stored?: { content: string; metadata: Record<string, unknown> },
): T {
  return withFields(written, fields, stored?.metadata ?? {}, () =>
    storedHeader(stored),
  );
}

/**
 * A written record with the given fields as these values state them, in its
 * metadata and in the header of its document: absent where they state none.
 */
export function withFields<
  T extends { content: string; metadata: Record<string, unknown> },
>(
  written: T,
  fields: readonly string[],
  values: Record<string, unknown>,
  headerValues: () => Record<string, unknown>,
): T {
  if (fields.length === 0) return written;
  const metadata = withKeysOf(written.metadata, fields, values);
  const document = readMarkdownFrontmatter(written.content);
  const header = recordSchema.safeParse(document.data);
  // A body alone states no header: its fields are the metadata's to write.
  const kept =
    header.success && Object.keys(header.data).length > 0
      ? withKeysOf(header.data, fields, headerValues())
      : undefined;
  return {
    ...written,
    ...(metadata && { metadata }),
    ...(kept && {
      content:
        Object.keys(kept).length > 0
          ? generateMarkdown(kept, document.content, {
              document: written.content,
            })
          : headerlessDocument(document.content),
    }),
  };
}

function storedHeader(
  stored: { content: string } | undefined,
): Record<string, unknown> {
  if (!stored) return {};
  const header = recordSchema.safeParse(
    readMarkdownFrontmatter(stored.content).data,
  );
  return header.success ? header.data : {};
}

/** Markdown with the given frontmatter keys removed; unchanged when it has none of them. */
export function withoutFrontmatterFields(
  content: string,
  fields: readonly string[],
): string {
  if (fields.length === 0) return content;
  const parsed = readMarkdownFrontmatter(content);
  const data = recordSchema.safeParse(parsed.data);
  if (!data.success) return content;
  const kept = dropFields(data.data, fields);
  if (!kept) return content;
  return Object.keys(kept).length > 0
    ? generateMarkdown(kept, parsed.content, { document: content })
    : headerlessDocument(parsed.content);
}
