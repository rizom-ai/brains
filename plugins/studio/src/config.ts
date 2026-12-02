import { z } from "@brains/utils/zod";
import { formatLabel, pluralizeLabel } from "@brains/utils/string-utils";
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
import type { StudioContext } from "./studio-context";
// Base-note entity type id (mirrors NOTE_ENTITY_TYPE in @brains/entity-service,
// which plugins may not import directly and @brains/plugins does not re-export).
const NOTE_ENTITY_TYPE = "note";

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
  if (entityType === "grouping-definitions")
    return { label: display?.label ?? "Groupings", pluralLabel: "Groupings" };
  const defaultLabel =
    entityType === NOTE_ENTITY_TYPE ? "Note" : formatLabel(entityType);
  const label = display?.label ?? defaultLabel;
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
 * Where a type keeps its translations: the field that holds them by
 * language, and for each text it translates, where that text's translation
 * sits in a language's entry. A schema declares it on that field with
 * `.meta({ studioTranslations: { "<source path>": "<target path>" } })`; see
 * the editor's translation paths for how a path is written.
 */
export interface StudioTranslations {
  field: string;
  paths: Record<string, string>;
}

const translationPathsSchema = z.record(z.string(), z.string());

export function readStudioTranslations(
  shape: Record<string, unknown>,
): StudioTranslations | undefined {
  for (const [field, schema] of Object.entries(shape)) {
    const paths = translationPathsSchema.safeParse(
      readMetadata(schema)?.["studioTranslations"],
    );
    if (paths.success) return { field, paths: paths.data };
  }
  return undefined;
}

/**
 * String fields holding image-entity ids follow the <role>ImageId naming
 * convention (coverImageId, ogImageId, plain imageId).
 */
function isImageReferenceField(name: string): boolean {
  return name === "imageId" || name.endsWith("ImageId");
}

/**
 * Map a single Zod field to a form widget descriptor
 */
export function zodFieldToStudioWidget(
  name: string,
  fieldSchema: unknown,
): StudioFieldWidget {
  const { inner, required, defaultValue } = unwrapField(fieldSchema);
  const kind = getKind(inner);
  const effectiveDefault = defaultValue ?? readLiteralValue(inner);
  const condition = readStudioCondition(fieldSchema);
  const column = readStudioColumn(fieldSchema);

  const base: StudioFieldWidget = {
    name,
    label: formatLabel(name),
    widget: "string",
    ...(!required && { required: false }),
    ...(effectiveDefault !== undefined && { default: effectiveDefault }),
    ...(condition && { condition }),
    // A schema marks a credential with `.meta({ studioSecret: true })`.
    ...(readMetadata(fieldSchema)?.["studioSecret"] === true && {
      secret: true as const,
    }),
    // A schema puts a field in a row column with `.meta({ studioColumn })`.
    ...(column && { column }),
  };

  const studioWidget = readStudioWidget(fieldSchema);
  if (studioWidget) return { ...base, widget: studioWidget };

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
      const elementWidget = zodFieldToStudioWidget("item", elementType);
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
        ([key, value]) => zodFieldToStudioWidget(key, value),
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
      const value = zodFieldToStudioWidget("value", inner.def.valueType);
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
