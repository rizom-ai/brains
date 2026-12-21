import {
  headerlessDocument,
  readMarkdownFrontmatter,
} from "@brains/utils/markdown-frontmatter";
import { isPlainRecord } from "@brains/utils/predicates";
import { z } from "@brains/utils/zod";
import { editableFieldsOf } from "./editable-fields";
import { stableJson } from "./entity-revision";
import type { EntityAdapter } from "./entity-adapter-types";
import type { BaseEntity, FrontmatterSchema } from "./types";

/**
 * The body fields a type presents beside its header: their schema, and how
 * they are read from a stored document and written into one.
 */
export interface AdapterBodyFields {
  readonly schema: z.ZodObject<z.ZodRawShape>;
  /** Their values in a stored document; a field it does not hold is left out. */
  read(document: string): Record<string, unknown>;
  /**
   * The stored document with these values in its body, written as the type
   * writes it. A value left undefined removes its field.
   */
  write(document: string, values: Record<string, unknown>): string;
}

/**
 * A type's body fields, read and written through its own adapter: a
 * document is read into its metadata, and the metadata with the new values
 * is written back as the type writes it; or, for a type whose metadata does
 * not hold them, as its adapter states. Undefined for a type with none.
 */
export function bodyFieldsOfAdapter(
  adapter: EntityAdapter<BaseEntity> | undefined,
  type: string,
): AdapterBodyFields | undefined {
  const schema = adapter?.bodyFieldsSchema;
  if (!adapter || !schema) return undefined;
  // A type whose metadata does not hold them reads and writes them itself.
  if (adapter.documentBodyFields)
    return Object.freeze({ schema, ...adapter.documentBodyFields });
  const keys = Object.keys(schema.shape);
  const metadataOf = (document: string): Record<string, unknown> => {
    const metadata = adapter.fromMarkdown(document).metadata;
    return isPlainRecord(metadata) ? metadata : {};
  };
  return Object.freeze({
    schema,
    read: (document: string) => {
      const metadata = metadataOf(document);
      return Object.fromEntries(
        keys.flatMap((key) =>
          metadata[key] === undefined ? [] : [[key, metadata[key]]],
        ),
      );
    },
    write: (document: string, values: Record<string, unknown>) => {
      const read = adapter.fromMarkdown(document);
      const metadata = { ...metadataOf(document) };
      for (const key of keys) {
        if (values[key] === undefined) delete metadata[key];
        else metadata[key] = values[key];
      }
      return adapter.toMarkdown({
        id: type,
        entityType: type,
        contentHash: "",
        visibility: "public",
        created: "",
        updated: "",
        ...read,
        // The adapter writes a document; the body read is framed as one
        // stating no header, so nothing it opens with is read as one.
        content: headerlessDocument(read.content ?? ""),
        metadata,
      });
    },
  });
}

/** Values read from a document, or undefined when it cannot be read. */
function readable(
  read: () => Record<string, unknown>,
): Record<string, unknown> | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

function headerOf(document: string): Record<string, unknown> {
  const { data } = readMarkdownFrontmatter(document);
  return isPlainRecord(data) ? data : {};
}

/** A value as its field reads it, or as written when the field refuses it. */
function valueAs(field: z.core.$ZodType | undefined, value: unknown): unknown {
  if (!field) return value;
  const parsed = z.safeParse(field, value);
  return parsed.success ? parsed.data : value;
}

/**
 * The fields of a schema the brain owns whose values differ between two
 * readings. Nothing differs when the stored one cannot be read: there is
 * no value to hold the next to. A next one that cannot be read holds none.
 */
function changedIn(
  schema: FrontmatterSchema,
  stored: Record<string, unknown> | undefined,
  next: Record<string, unknown> | undefined,
): string[] {
  if (!stored) return [];
  const editable = editableFieldsOf(schema).shape;
  return Object.entries(schema.shape)
    .filter(
      ([key, field]) =>
        !Object.hasOwn(editable, key) &&
        stableJson(valueAs(field, stored[key])) !==
          stableJson(valueAs(field, next?.[key])),
    )
    .map(([key]) => key);
}

/**
 * The fields the brain owns that differ between a stored document and the
 * one that would replace it: header fields the frontmatter schema marks as
 * its own (see `editableFieldsOf`), then body fields the type's body field
 * schema marks the same way. Values are compared as their fields read them,
 * so the order of keys, their quoting and a default left out do not differ;
 * a field neither document states is the same in both. A stored header or
 * body that cannot be read holds nothing to compare, and names no field.
 */
export function changedBrainOwnedFields(input: {
  frontmatterSchema?: FrontmatterSchema | undefined;
  bodyFields?: Pick<AdapterBodyFields, "schema" | "read"> | undefined;
  stored: string;
  next: string;
}): string[] {
  const { frontmatterSchema, bodyFields, stored, next } = input;
  return [
    ...(frontmatterSchema
      ? changedIn(
          frontmatterSchema,
          readable(() => headerOf(stored)),
          readable(() => headerOf(next)),
        )
      : []),
    ...(bodyFields
      ? changedIn(
          bodyFields.schema,
          readable(() => bodyFields.read(stored)),
          readable(() => bodyFields.read(next)),
        )
      : []),
  ];
}
