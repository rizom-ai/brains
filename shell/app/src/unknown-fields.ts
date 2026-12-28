import { z } from "@brains/utils/zod";
import { isRecord } from "@brains/utils/is-record";

/** A field someone wrote where the schema has none, so parsing drops it. */
export interface UnknownField {
  /** Where it stands, e.g. `permissions.rules.0`; empty at the top. */
  path: string;
  field: string;
  /** The fields that place does have. */
  known: string[];
}

/**
 * The fields of `value` that `schema` drops without a word. A strict object
 * refuses them itself, and one open to any field keeps them; neither has any.
 */
export function unknownFields(
  schema: unknown,
  value: unknown,
  path: readonly string[] = [],
): UnknownField[] {
  if (
    schema instanceof z.ZodOptional ||
    schema instanceof z.ZodNullable ||
    schema instanceof z.ZodDefault ||
    schema instanceof z.ZodPrefault
  ) {
    return unknownFields(schema.unwrap(), value, path);
  }
  if (schema instanceof z.ZodArray && Array.isArray(value)) {
    return value.flatMap((item, index) =>
      unknownFields(schema.element, item, [...path, String(index)]),
    );
  }
  if (!isRecord(value)) return [];
  if (schema instanceof z.ZodRecord) {
    return Object.entries(value).flatMap(([key, item]) =>
      unknownFields(schema.valueType, item, [...path, key]),
    );
  }
  if (!(schema instanceof z.ZodObject)) return [];

  const shape: Record<string, unknown> = schema.shape;
  const known = Object.keys(shape);
  return Object.entries(value).flatMap(([field, item]) => {
    if (Object.hasOwn(shape, field)) {
      return unknownFields(shape[field], item, [...path, field]);
    }
    return schema.def.catchall ? [] : [{ path: path.join("."), field, known }];
  });
}
