import { isRecord } from "@brains/utils/is-record";
import { slugify } from "@brains/utils/string-utils";
import type {
  TranslationPath,
  TranslationSegment,
} from "@brains/utils/translation-path";
import type { FieldDescriptor } from "./api";

/** One text of an entry to translate, and where its translation goes. */
export interface TranslatableText {
  path: TranslationPath;
  text: string;
}

/** Whether an original is a text to translate: written, not empty. */
export function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/** What one item of a list is drawn as: its fields, or its one kind. */
function itemDescriptor(list: FieldDescriptor): FieldDescriptor | undefined {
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
  list: FieldDescriptor,
  item: unknown,
): TranslationSegment | null {
  const key = list.translationKey;
  const value = key !== undefined && isRecord(item) ? item[key] : undefined;
  return key !== undefined && typeof value === "string" ? { key, value } : null;
}

/** The fields of the kind a value of several kinds is. */
function variantFields(
  descriptor: FieldDescriptor,
  value: unknown,
): FieldDescriptor[] | undefined {
  if (!isRecord(value)) return undefined;
  const discriminator = descriptor.discriminator ?? "kind";
  return descriptor.variants?.find(
    (variant) => variant.value === value[discriminator],
  )?.fields;
}

/**
 * Every text one field holds to translate, in the order its fields and
 * items give them, each with the path of its translation: the same texts at
 * the same paths the server finds from the type's schema.
 */
export function fieldTexts(
  descriptor: FieldDescriptor,
  value: unknown,
  path: TranslationPath,
): TranslatableText[] {
  if (descriptor.translatable)
    return isText(value) ? [{ path, text: value }] : [];
  if (descriptor.widget === "variant") {
    const fields = variantFields(descriptor, value);
    return fields && isRecord(value) ? textsOf(fields, value, path) : [];
  }
  if (descriptor.widget === "list") {
    const item = itemDescriptor(descriptor);
    if (!item || !Array.isArray(value)) return [];
    return value.flatMap((entry) => {
      const segment = itemSegment(descriptor, entry);
      return segment ? fieldTexts(item, entry, [...path, segment]) : [];
    });
  }
  if (descriptor.widget === "map" || descriptor.widget === "grid") {
    const cell = descriptor.field;
    if (!cell || !isRecord(value)) return [];
    const valueOf: FieldDescriptor =
      descriptor.widget === "grid"
        ? { name: cell.name, label: cell.label, widget: "map", field: cell }
        : cell;
    return Object.entries(value).flatMap(([key, entry]) =>
      fieldTexts(valueOf, entry, [...path, key]),
    );
  }
  if (descriptor.fields && isRecord(value))
    return textsOf(descriptor.fields, value, path);
  return [];
}

/** Every text a set of fields holds to translate. */
function textsOf(
  fields: readonly FieldDescriptor[],
  value: Record<string, unknown>,
  path: TranslationPath,
): TranslatableText[] {
  return fields.flatMap((field) =>
    fieldTexts(field, value[field.name], [...path, field.name]),
  );
}

/** Every text an entry holds to translate, by its type's fields. */
export function translatableTexts(
  fields: readonly FieldDescriptor[],
  draft: Record<string, unknown>,
): TranslatableText[] {
  return textsOf(fields, draft, []);
}

/** Whether a field holds texts a language version can translate. */
export function containsTranslatable(
  descriptor: FieldDescriptor | undefined,
): boolean {
  if (!descriptor) return false;
  if (descriptor.translatable) return true;
  if (descriptor.widget === "list")
    return (
      descriptor.translationKey !== undefined &&
      containsTranslatable(itemDescriptor(descriptor))
    );
  if (descriptor.widget === "variant")
    return (descriptor.variants ?? []).some((variant) =>
      variant.fields.some(containsTranslatable),
    );
  if (descriptor.widget === "map" || descriptor.widget === "grid")
    return containsTranslatable(descriptor.field);
  return (descriptor.fields ?? []).some(containsTranslatable);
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
