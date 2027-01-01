import { z } from "@brains/utils/zod";
import {
  entityTypeLabel,
  formatLabel,
  pluralizeLabel,
} from "@brains/utils/string-utils";
import {
  getArrayElement,
  getKind,
  getObjectShape,
  hasStringFormat,
  readEnumValues,
  readLiteralValue,
  readMetadata,
  unwrapField,
} from "@brains/utils/zod-introspect";
import { isRecord } from "@brains/utils/is-record";
import { translationMarks } from "@brains/utils/translatable";
import type { StudioContext } from "./studio-context";
// Base-note entity type id (mirrors NOTE_ENTITY_TYPE in @brains/entity-service,
// which plugins may not import directly and @brains/plugins does not re-export).
const NOTE_ENTITY_TYPE = "note";

/**
 * The type that keeps an entry's language versions: `<type>:<entry
 * id>:<language>`, beside the entry's own file. Its entries are reached from
 * the entry they translate, never listed on their own.
 */
export const TRANSLATION_TYPE = "translation";

/**
 * Per-entity-type display metadata accepted by the editor API.
 * Structurally compatible with `EntityDisplayEntry` from `@brains/plugins` —
 * shell callers can pass their full registry map without conversion.
 */
export interface EntityDisplayLabel {
  label?: string | undefined;
}

export type StudioEntityDisplayMap = Partial<
  Record<string, EntityDisplayLabel>
>;

/**
 * Field widget descriptor the editor form renderer consumes.
 * (Inherited from the Sveltia widget vocabulary; now first-party.)
 */
export interface StudioFieldCondition {
  field: string;
  value: unknown;
}

export interface StudioFieldWidget {
  name: string;
  label: string;
  widget: string;
  /** What the field is for, as its schema describes it. */
  description?: string;
  required?: boolean;
  default?: unknown;
  options?: string[];
  condition?: StudioFieldCondition;
  field?: StudioFieldWidget;
  fields?: StudioFieldWidget[];
  /** For a value that is one of several kinds: the key that names its kind. */
  discriminator?: string;
  /** Each kind, the value its key takes, and that kind's own fields. */
  variants?: StudioFieldVariant[];
  /** For a map whose keys are a fixed set: those keys, in order. */
  keys?: string[];
  /** For a grid (a map of maps) whose outer keys are a fixed set: its rows. */
  rows?: string[];
  /** For a grid whose inner keys are a fixed set: its columns. */
  columns?: string[];
  /** Holds a credential: kept out of drafts saved in the browser. */
  secret?: true;
  /** The column of a Library row this field fills. */
  column?: StudioRowColumn;
  /** A text a language version of the entry translates. */
  translatable?: true;
  /**
   * A text whose empty value is a value, as in a site section: never asked
   * for, and kept as an empty text when cleared rather than removed.
   */
  empty?: true;
  /** For a list holding translatable texts: the key its items are matched
   * by in a language version. */
  translationKey?: string;
}

/** One kind of a value that is one of several kinds. */
export interface StudioFieldVariant {
  value: string;
  label: string;
  fields: StudioFieldWidget[];
}

/**
 * A union whose options are objects that one key tells apart, each setting
 * it to a fixed text: a choice of kind, each with its own fields. Any other
 * union has no variants.
 */
function readVariants(
  schema: unknown,
): { discriminator: string; variants: StudioFieldVariant[] } | undefined {
  if (!(schema instanceof z.ZodDiscriminatedUnion)) return undefined;
  const { discriminator } = schema.def;
  const variants = schema.def.options.map((option) => {
    const shape = getObjectShape(option);
    const value = shape ? readLiteralValue(shape[discriminator]) : undefined;
    if (!shape || typeof value !== "string") return undefined;
    return {
      value,
      label: formatLabel(value),
      fields: Object.entries(shape)
        .filter(([key]) => key !== discriminator)
        .map(([key, field]) => zodFieldToStudioWidget(key, field)),
    };
  });
  return variants.every((variant) => variant !== undefined)
    ? { discriminator, variants }
    : undefined;
}

/** What a field can show in a Library row, beside the title and status. */
export type StudioRowColumn = "date" | "excerpt" | "cover";
const STUDIO_ROW_COLUMNS: readonly StudioRowColumn[] = [
  "date",
  "excerpt",
  "cover",
];

function readStudioColumn(fieldSchema: unknown): StudioRowColumn | undefined {
  const column = readMetadata(fieldSchema)?.["studioColumn"];
  return STUDIO_ROW_COLUMNS.find((candidate) => candidate === column);
}

const LONG_TEXT_FIELDS = new Set([
  "description",
  "excerpt",
  "summary",
  "tagline",
  "story",
]);

/**
 * Notes use whole-document editing unless their type participates in a
 * registered grouping. Participation exposes the effective Properties schema
 * for every note, including notes with no membership yet.
 */
export function isRawEntityType(
  entityType: string,
  entities: Pick<StudioContext["entities"], "isGroupingContributor">,
): boolean {
  return (
    entityType === NOTE_ENTITY_TYPE &&
    !entities.isGroupingContributor(entityType)
  );
}

/** How a type's entries nest, as Studio presents and creates them. */
export interface StudioTypeHierarchy {
  /** What a level of the hierarchy is called. */
  kind: "page" | "folder";
  /** Whether new entries may be created inside a folder. */
  nested: boolean;
}

/**
 * How Studio nests a type's entries. Site content is organised in pages.
 * Directory-sync exports notes as one segment at its root, so new notes are
 * created there rather than inside a folder.
 */
export function studioTypeHierarchy(entityType: string): StudioTypeHierarchy {
  return {
    kind: entityType === "site-content" ? "page" : "folder",
    nested: entityType !== NOTE_ENTITY_TYPE,
  };
}

/**
 * Resolve the display labels for an entity type, honouring any
 * entityDisplay label. A site's pluralName is the path its pages live under,
 * not a name: book sections open under /books but are sections.
 */
export function entityTypeLabels(
  entityType: string,
  display?: EntityDisplayLabel,
): { label: string; pluralLabel: string } {
  // A site may present its published portfolio as Projects. Studio names
  // the content type, distinct from the grouping for ongoing work.
  if (entityType === "case-study")
    return { label: "Case study", pluralLabel: "Case studies" };
  if (entityType === "grouping-definitions")
    return { label: display?.label ?? "Groupings", pluralLabel: "Groupings" };
  const label = entityTypeLabel(entityType, display);
  return { label, pluralLabel: pluralizeLabel(label) };
}

function readStudioCondition(
  schema: unknown,
): StudioFieldCondition | undefined {
  const condition = readMetadata(schema)?.["studioCondition"];
  if (
    !isRecord(condition) ||
    typeof condition["field"] !== "string" ||
    !Object.hasOwn(condition, "value")
  ) {
    return undefined;
  }
  return { field: condition["field"], value: condition["value"] };
}

/** Presentations a schema can ask Studio for, by `studioWidget` metadata. */
const STUDIO_WIDGETS = [
  // People assigned from the brain's members.
  "members",
  // People named, by name only.
  "people",
  // Facts about where an entry came from: shown read-only, never edited.
  "provenance",
  // Bookkeeping no one reads or edits: left off the form.
  "hidden",
  // Long prose under a name that does not say so: edited as text, not on
  // one line.
  "text",
] as const;

function readStudioWidget(
  schema: unknown,
): (typeof STUDIO_WIDGETS)[number] | undefined {
  const widget = readMetadata(schema)?.["studioWidget"];
  return STUDIO_WIDGETS.find((candidate) => candidate === widget);
}

/**
 * String fields holding image-entity ids follow the <role>ImageId naming
 * convention (coverImageId, ogImageId, plain imageId).
 */
function isImageReferenceField(name: string): boolean {
  return name === "imageId" || name.endsWith("ImageId");
}

/** How a field's widget is derived beyond its schema. */
export interface StudioWidgetOptions {
  /** Texts the schema lets be empty are kept empty, never asked for. */
  emptyTexts?: boolean;
}

/**
 * Map a single Zod field to a form widget descriptor
 */
export function zodFieldToStudioWidget(
  name: string,
  fieldSchema: unknown,
  options: StudioWidgetOptions = {},
): StudioFieldWidget {
  const { inner, required, defaultValue } = unwrapField(fieldSchema);
  const kind = getKind(inner);
  // A site section's text may be empty where its schema allows it.
  const emptyText =
    options.emptyTexts === true &&
    required &&
    kind === "string" &&
    inner instanceof z.ZodType &&
    inner.safeParse("").success;
  const effectiveDefault =
    defaultValue ?? (required ? onlyStart(inner) : undefined);
  const condition = readStudioCondition(fieldSchema);
  const column = readStudioColumn(fieldSchema);
  // A type marks its translatable texts, and the key each list holding them
  // is matched by, for its language versions.
  const { translatable, translationKey } = translationMarks(fieldSchema);
  const description = describedBy(fieldSchema, inner);

  const base: StudioFieldWidget = {
    name,
    label: formatLabel(name),
    widget: "string",
    ...(description !== undefined && { description }),
    ...((!required || emptyText) && { required: false }),
    ...(emptyText && { empty: true as const }),
    ...(effectiveDefault !== undefined && { default: effectiveDefault }),
    ...(condition && { condition }),
    // A schema marks a credential with `.meta({ studioSecret: true })`.
    ...(readMetadata(fieldSchema)?.["studioSecret"] === true && {
      secret: true as const,
    }),
    // A schema puts a field in a row column with `.meta({ studioColumn })`.
    ...(column && { column }),
    ...(translatable && { translatable: true as const }),
    ...(translationKey !== undefined && { translationKey }),
  };

  const studioWidget = readStudioWidget(fieldSchema);
  if (studioWidget) {
    // A choice stays one, however its schema has it shown.
    const choices = kind === "enum" ? readEnumValues(inner) : undefined;
    return {
      ...base,
      widget: studioWidget,
      ...(choices && { options: choices }),
    };
  }

  switch (kind) {
    case "string": {
      if (isImageReferenceField(name)) {
        return { ...base, widget: "image" };
      }
      if (hasStringFormat(inner, "datetime")) {
        return { ...base, widget: "datetime" };
      }
      if (hasStringFormat(inner, "date")) {
        return { ...base, widget: "date" };
      }
      if (LONG_TEXT_FIELDS.has(name)) {
        return { ...base, widget: "text" };
      }
      return { ...base, widget: "string" };
    }
    case "number":
      return { ...base, widget: "number" };
    case "boolean":
      return { ...base, widget: "boolean" };
    case "enum": {
      const options = readEnumValues(inner);
      return { ...base, widget: "select", ...(options ? { options } : {}) };
    }
    case "array": {
      const elementType = getArrayElement(inner);
      const elementWidget = zodFieldToStudioWidget(
        "item",
        elementType,
        options,
      );
      if (elementWidget.widget === "object" && elementWidget.fields) {
        return { ...base, widget: "list", fields: elementWidget.fields };
      }
      // Items of several kinds: each item chooses its kind.
      if (elementWidget.widget === "variant") {
        return {
          ...base,
          widget: "list",
          field: { ...elementWidget, name, label: formatLabel(name) },
        };
      }
      return {
        ...base,
        widget: "list",
        field: { name, label: formatLabel(name), widget: elementWidget.widget },
      };
    }
    case "object": {
      const fields = Object.entries(getObjectShape(inner) ?? {}).map(
        ([key, value]) => zodFieldToStudioWidget(key, value, options),
      );
      return { ...base, widget: "object", fields };
    }
    // A record, a value that is one of several kinds, or an unknown value
    // cannot be typed as text: it reads as structure instead of a blank box
    // that would overwrite it.
    case "union": {
      const kinds = readVariants(inner);
      return kinds
        ? { ...base, widget: "variant", ...kinds }
        : { ...base, widget: "object" };
    }
    case "record": {
      // A map: each key with its value, edited as that value's own kind.
      // Values of no shape Studio edits keep the map read-only.
      if (!(inner instanceof z.ZodRecord)) return { ...base, widget: "object" };
      const value = zodFieldToStudioWidget(
        "value",
        inner.def.valueType,
        options,
      );
      if (value.widget === "object" && !value.fields)
        return { ...base, widget: "object" };
      const keys = readEnumValues(inner.def.keyType);
      // A map of maps is a table: a row for each outer key, a column for
      // each inner key, a cell for each value.
      if (value.widget === "map" && value.field) {
        const { keys: columns, field: cell } = value;
        return {
          ...base,
          widget: "grid",
          ...(keys && { rows: keys }),
          ...(columns && { columns }),
          field: cell,
        };
      }
      return { ...base, widget: "map", field: value, ...(keys && { keys }) };
    }
    case "unknown":
    case "any":
      return { ...base, widget: "object" };
    case "literal":
      return { ...base, widget: "string" };
    default:
      return { ...base, widget: "string" };
  }
}

/**
 * What a field the author must fill starts as, where its schema leaves one
 * answer: its fixed value, or a list with nothing in it yet.
 */
function onlyStart(inner: unknown): unknown {
  const literal = readLiteralValue(inner);
  if (literal !== undefined) return literal;
  return inner instanceof z.ZodArray && inner.safeParse([]).success
    ? []
    : undefined;
}

/** What a field is for, as its schema says with `.describe()`, on the field
 * or on what it wraps. */
function describedBy(...schemas: unknown[]): string | undefined {
  return schemas
    .map((schema) =>
      schema instanceof z.ZodType ? schema.description?.trim() : undefined,
    )
    .find((text): text is string => text !== undefined && text !== "");
}
