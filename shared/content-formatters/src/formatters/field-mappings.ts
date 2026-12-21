import { z } from "@brains/utils/zod";

/**
 * Field mapping configuration for structured content formatting
 */
export interface FieldMapping {
  /** The data field name (supports dot notation for nested fields) */
  key: string;
  /** The markdown heading label */
  label: string;
  /** The field type */
  type: "string" | "number" | "object" | "array" | "custom" | "record";
  /** Child mappings for object types */
  children?: FieldMapping[];
  /** For arrays: the type of each item */
  itemType?: "string" | "number" | "object";
  /** For arrays of objects: mappings for each item's fields */
  itemMappings?: FieldMapping[];
  /** For records: mappings for the fields of each value, keyed by the record key */
  valueMappings?: FieldMapping[];
  /**
   * Compact layout, for arrays of objects: the item field whose value is
   * the item's heading. Two items may share a title.
   */
  itemTitle?: string;
  /**
   * Compact layout, for arrays of objects without a title field: the word
   * a numbered item's heading opens with (`Step` gives `### Step 1`); the
   * list's label without it.
   */
  itemLabel?: string;
  /**
   * Compact layout: a single-line value, written as `- **Label:** value`
   * under the section it belongs to.
   */
  line?: boolean;
  /** Custom formatter function for the field */
  formatter?: (value: unknown) => string;
  /** Custom parser function for the field */
  parser?: (text: string) => unknown;
}

/**
 * Configuration for the structured content formatter
 */
export interface FormatterConfig {
  /** The main title for the content */
  title: string;
  /** Field mappings that define the structure */
  mappings: FieldMapping[];
  /**
   * `sections` (the default) gives every field its own heading under a
   * title line. `compact` (docs/external-plugin-authoring.md, The stored format) writes no
   * title line, a single-line value as a labeled line, a group's one prose
   * field as its plain text and a keyed record as one heading per key; it
   * reads the sectioned layout too, and refuses a heading or a label the
   * type does not name, and a named section stated twice.
   */
  layout?: "sections" | "compact";
}

/** What a field's schema metadata may state about its place in a body. */
const mappingMetaSchema = z
  .object({
    label: z.string().optional(),
    line: z.boolean().optional(),
    itemTitle: z.string().optional(),
    itemLabel: z.string().optional(),
  })
  .loose();

/** A key as a label: `ctaButtonText` gives `Cta button text`. */
function labelOf(key: string): string {
  const words = key.replace(/([a-z0-9])([A-Z])/gu, "$1 $2").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A schema without its optional, default and nullable wrappers, and every meta it carries. */
function unwrapped(schema: z.core.$ZodType): {
  inner: z.core.$ZodType;
  meta: z.output<typeof mappingMetaSchema>;
} {
  const own = mappingMetaSchema.parse(z.globalRegistry.get(schema) ?? {});
  if (
    schema instanceof z.ZodOptional ||
    schema instanceof z.ZodNullable ||
    schema instanceof z.ZodDefault
  ) {
    const inner = unwrapped(schema.unwrap());
    return { inner: inner.inner, meta: { ...inner.meta, ...own } };
  }
  return { inner: schema, meta: own };
}

function scalarType(schema: z.core.$ZodType): "string" | "number" | undefined {
  if (
    schema instanceof z.ZodString ||
    schema instanceof z.ZodEnum ||
    schema instanceof z.ZodLiteral
  )
    return "string";
  if (schema instanceof z.ZodNumber) return "number";
  return undefined;
}

function mappingOf(key: string, schema: z.core.$ZodType): FieldMapping {
  const { inner, meta } = unwrapped(schema);
  const base = {
    key,
    label: meta.label ?? labelOf(key),
  };
  const scalar = scalarType(inner);
  if (scalar)
    return { ...base, type: scalar, ...(meta.line === true && { line: true }) };
  if (inner instanceof z.ZodObject)
    return {
      ...base,
      type: "object",
      children: fieldMappingsFromSchema(inner),
    };
  if (inner instanceof z.ZodRecord) {
    const value = unwrapped(inner.valueType).inner;
    return {
      ...base,
      type: "record",
      ...(value instanceof z.ZodObject && {
        valueMappings: fieldMappingsFromSchema(value),
      }),
    };
  }
  if (inner instanceof z.ZodArray) {
    const element = unwrapped(inner.element).inner;
    const item = scalarType(element);
    if (item) return { ...base, type: "array", itemType: item };
    if (element instanceof z.ZodObject)
      return {
        ...base,
        type: "array",
        itemType: "object",
        ...(meta.itemTitle !== undefined && { itemTitle: meta.itemTitle }),
        ...(meta.itemLabel !== undefined && { itemLabel: meta.itemLabel }),
        itemMappings: fieldMappingsFromSchema(element),
      };
  }
  throw new Error(`Field "${key}" has no place in a structured body`);
}

/**
 * A body's field mappings derived from its schema: each field's label is
 * its `label` metadata or its key in words, a `line: true` field is a
 * labeled line, and a list of objects is headed by its `itemTitle` field
 * or numbered under its `itemLabel`.
 */
export function fieldMappingsFromSchema(schema: z.ZodObject): FieldMapping[] {
  return Object.entries(schema.shape).map(([key, field]) =>
    mappingOf(key, field),
  );
}
