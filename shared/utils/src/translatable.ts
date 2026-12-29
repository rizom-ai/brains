import { textAt, type TranslationPath } from "./translation-path";
import { z } from "./zod";

/*
 * Translation, for every type: a type marks its translatable text fields
 * with `.meta({ translatable: true })`, and each list that holds such fields
 * names the key its items are matched by, `.meta({ translationKey: "id" })`.
 * A language version of an entry has the entry's shape and holds only
 * translated text; list items carry their key and their translated fields.
 */

/** A text field as a type marks it translatable. */
export const TRANSLATABLE: { translatable: true } = { translatable: true };

interface Peeled {
  inner: unknown;
  meta: Record<string, unknown>;
}

/** The schema under its wrappers, with the metadata of every layer. */
function peel(schema: unknown, meta: Record<string, unknown> = {}): Peeled {
  const own = schema instanceof z.ZodType ? (schema.meta() ?? {}) : {};
  const merged = { ...own, ...meta };
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodNullable)
    return peel(schema.unwrap(), merged);
  if (schema instanceof z.ZodDefault) return peel(schema.def.innerType, merged);
  if (schema instanceof z.ZodPipe) return peel(schema.def.out, merged);
  return { inner: schema, meta: merged };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The option of a discriminated union a value is an instance of. */
function variantOf(union: z.ZodDiscriminatedUnion, value: unknown): unknown {
  if (!isRecord(value)) return undefined;
  const discriminator = union.def.discriminator;
  return union.def.options.find((option) => {
    const field =
      option instanceof z.ZodObject ? option.shape[discriminator] : undefined;
    return (
      field instanceof z.ZodLiteral &&
      field.def.values.some((literal) => literal === value[discriminator])
    );
  });
}

function keyOf(meta: Record<string, unknown>): string | undefined {
  const key = meta["translationKey"];
  return typeof key === "string" ? key : undefined;
}

/** Whether a type has any field a language version can translate. */
export function hasTranslatableFields(schema: unknown): boolean {
  const { inner, meta } = peel(schema);
  if (inner instanceof z.ZodString) return meta["translatable"] === true;
  if (inner instanceof z.ZodObject)
    return Object.values(inner.shape).some(hasTranslatableFields);
  if (inner instanceof z.ZodArray) return hasTranslatableFields(inner.element);
  if (inner instanceof z.ZodRecord)
    return hasTranslatableFields(inner.def.valueType);
  if (inner instanceof z.ZodDiscriminatedUnion)
    return inner.def.options.some(hasTranslatableFields);
  return false;
}

/** One translatable text of an entry, and where its translation goes. */
export interface TranslatableText {
  path: TranslationPath;
  text: string;
}

/**
 * Every translatable text an entry holds, in the order its schema and its
 * lists give them. An item of a list without a key, or whose key is not a
 * string, has no texts to translate.
 */
export function translatableTexts(
  schema: unknown,
  value: unknown,
  path: TranslationPath = [],
): TranslatableText[] {
  const { inner, meta } = peel(schema);
  if (inner instanceof z.ZodString)
    return meta["translatable"] === true &&
      typeof value === "string" &&
      value.trim() !== ""
      ? [{ path, text: value }]
      : [];
  if (inner instanceof z.ZodObject && isRecord(value))
    return Object.entries(inner.shape).flatMap(([name, field]) =>
      translatableTexts(field, value[name], [...path, name]),
    );
  if (inner instanceof z.ZodArray && Array.isArray(value)) {
    const key = keyOf(meta);
    if (!key) return [];
    return value.flatMap((item) => {
      const id = isRecord(item) ? item[key] : undefined;
      return typeof id === "string"
        ? translatableTexts(inner.element, item, [...path, { key, value: id }])
        : [];
    });
  }
  if (inner instanceof z.ZodRecord && isRecord(value))
    return Object.entries(value).flatMap(([name, item]) =>
      translatableTexts(inner.def.valueType, item, [...path, name]),
    );
  if (inner instanceof z.ZodDiscriminatedUnion)
    return translatableTexts(variantOf(inner, value), value, path);
  return [];
}

function localized(schema: unknown, value: unknown, version: unknown): unknown {
  const { inner, meta } = peel(schema);
  if (inner instanceof z.ZodString)
    return meta["translatable"] === true &&
      typeof version === "string" &&
      version.trim() !== ""
      ? version
      : value;
  if (inner instanceof z.ZodObject && isRecord(value)) {
    const given = isRecord(version) ? version : {};
    return Object.fromEntries(
      Object.entries(value).map(([name, item]) => [
        name,
        name in inner.shape
          ? localized(inner.shape[name], item, given[name])
          : item,
      ]),
    );
  }
  if (inner instanceof z.ZodArray && Array.isArray(value)) {
    const key = keyOf(meta);
    const given = Array.isArray(version) ? version : [];
    return value.map((item) => {
      const id = key && isRecord(item) ? item[key] : undefined;
      const match =
        key && typeof id === "string"
          ? given.find(
              (candidate) => isRecord(candidate) && candidate[key] === id,
            )
          : undefined;
      return localized(inner.element, item, match);
    });
  }
  if (inner instanceof z.ZodRecord && isRecord(value)) {
    const given = isRecord(version) ? version : {};
    return Object.fromEntries(
      Object.entries(value).map(([name, item]) => [
        name,
        localized(inner.def.valueType, item, given[name]),
      ]),
    );
  }
  if (inner instanceof z.ZodDiscriminatedUnion)
    return localized(variantOf(inner, value), value, version);
  return value;
}

/**
 * The entry in a version's language: each translatable text the version
 * gives, and everything else as the original has it. Whatever the version
 * gives for a field, item or key the original does not have is ignored.
 */
export function localize<T>(
  schema: z.ZodType<T>,
  original: T,
  version: unknown,
): T;
export function localize(
  schema: unknown,
  original: unknown,
  version: unknown,
): unknown;
export function localize(
  schema: unknown,
  original: unknown,
  version: unknown,
): unknown {
  return version === undefined
    ? original
    : localized(schema, original, version);
}

/** How many of an entry's translatable texts a version does not give yet. */
export function missingTexts(
  schema: unknown,
  original: unknown,
  version: unknown,
): number {
  return translatableTexts(schema, original).filter(
    ({ path }) => textAt(version, path) === undefined,
  ).length;
}

/**
 * The marks one field carries, through its wrappers: whether it is a
 * translatable text, and for a list, the key its items are matched by.
 */
export function translationMarks(schema: unknown): {
  translatable: boolean;
  translationKey?: string;
} {
  const { inner, meta } = peel(schema);
  const key = inner instanceof z.ZodArray ? keyOf(meta) : undefined;
  return {
    translatable: inner instanceof z.ZodString && meta["translatable"] === true,
    ...(key !== undefined && { translationKey: key }),
  };
}
