import { isRecord } from "@brains/utils/is-record";
import { slugify } from "@brains/utils/string-utils";
import {
  textAt,
  type TranslationPath,
  type TranslationSegment,
} from "@brains/utils/translation-path";

/**
 * A field as Studio describes it, as far as translation reads it: the
 * server's widget descriptors and the editor's alike.
 */
export interface TranslationField {
  name: string;
  label: string;
  widget: string;
  field?: TranslationField | undefined;
  fields?: readonly TranslationField[] | undefined;
  discriminator?: string | undefined;
  variants?:
    | ReadonlyArray<{ value: string; fields: readonly TranslationField[] }>
    | undefined;
  translatable?: true | undefined;
  translationKey?: string | undefined;
}

/** One text of an entry to translate, and where its translation goes. An
 * original the entry leaves empty is an empty text. */
export interface TranslatableText {
  path: TranslationPath;
  text: string;
}

/** Whether an original is a text to translate: written, not empty. */
export function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/** What one item of a list is drawn as: its fields, or its one kind. */
function itemField(list: TranslationField): TranslationField | undefined {
  if (list.fields)
    return {
      name: list.name,
      label: list.label,
      widget: "object",
      fields: list.fields,
    };
  return list.field;
}

/**
 * Where an item of a list sits in a language version: named by the key the
 * list's items are matched by. An item of a list without a key, or whose
 * key is not a text, has no place there.
 */
export function itemSegment(
  list: TranslationField,
  item: unknown,
): TranslationSegment | null {
  const key = list.translationKey;
  const value = key !== undefined && isRecord(item) ? item[key] : undefined;
  return key !== undefined && typeof value === "string" ? { key, value } : null;
}

/** The fields of the kind a value of several kinds is. */
function variantFields(
  field: TranslationField,
  value: unknown,
): readonly TranslationField[] | undefined {
  if (!isRecord(value)) return undefined;
  const discriminator = field.discriminator ?? "kind";
  return field.variants?.find(
    (variant) => variant.value === value[discriminator],
  )?.fields;
}

/**
 * Every text one field holds to translate, in the order its fields and
 * items give them, each with the path of its translation: the texts the
 * server finds from the type's schema, at the same paths. Given a version,
 * a text the entry leaves empty but the version translates is one too, as
 * an empty text: its translation can still be edited or cleared. Lists and
 * maps are the entry's own; what a version gives for an item or key the
 * entry lacks is not.
 */
export function fieldTexts(
  field: TranslationField,
  value: unknown,
  path: TranslationPath,
  version?: unknown,
): TranslatableText[] {
  if (field.translatable) {
    if (isText(value)) return [{ path, text: value }];
    return version !== undefined && textAt(version, path) !== undefined
      ? [{ path, text: "" }]
      : [];
  }
  if (field.widget === "variant") {
    const fields = variantFields(field, value);
    return fields && isRecord(value)
      ? textsOf(fields, value, path, version)
      : [];
  }
  if (field.widget === "list") {
    const item = itemField(field);
    if (!item || !Array.isArray(value)) return [];
    return value.flatMap((entry) => {
      const segment = itemSegment(field, entry);
      return segment
        ? fieldTexts(item, entry, [...path, segment], version)
        : [];
    });
  }
  if (field.widget === "map" || field.widget === "grid") {
    const cell = field.field;
    if (!cell || !isRecord(value)) return [];
    const valueOf: TranslationField =
      field.widget === "grid"
        ? { name: cell.name, label: cell.label, widget: "map", field: cell }
        : cell;
    return Object.entries(value).flatMap(([key, entry]) =>
      fieldTexts(valueOf, entry, [...path, key], version),
    );
  }
  if (field.fields && (isRecord(value) || version !== undefined))
    return textsOf(field.fields, isRecord(value) ? value : {}, path, version);
  return [];
}

function textsOf(
  fields: readonly TranslationField[],
  value: Record<string, unknown>,
  path: TranslationPath,
  version: unknown,
): TranslatableText[] {
  return fields.flatMap((field) =>
    fieldTexts(field, value[field.name], [...path, field.name], version),
  );
}

/** Every text an entry holds to translate, by its type's fields; given a
 * version, with the ones the entry leaves empty that it translates. */
export function translatableTexts(
  fields: readonly TranslationField[],
  entry: Record<string, unknown>,
  version?: unknown,
): TranslatableText[] {
  return textsOf(fields, entry, [], version);
}

/** Whether a field holds texts a language version can translate. */
export function containsTranslatable(
  field: TranslationField | undefined,
): boolean {
  if (!field) return false;
  if (field.translatable) return true;
  if (field.widget === "list")
    return (
      field.translationKey !== undefined &&
      containsTranslatable(itemField(field))
    );
  if (field.widget === "variant")
    return (field.variants ?? []).some((variant) =>
      variant.fields.some(containsTranslatable),
    );
  if (field.widget === "map" || field.widget === "grid")
    return containsTranslatable(field.field);
  return (field.fields ?? []).some(containsTranslatable);
}

/**
 * A key for a new item of a keyed list: its noun and the next number no
 * item holds yet, as `step-3`.
 */
export function uniqueItemKey(
  noun: string,
  items: readonly Record<string, unknown>[],
  key: string,
): string {
  const base = slugify(noun.replace(/^an? /u, "")) || "item";
  const taken = new Set(items.map((item) => item[key]));
  const free = (number: number): string =>
    taken.has(`${base}-${number}`) ? free(number + 1) : `${base}-${number}`;
  return free(items.length + 1);
}
