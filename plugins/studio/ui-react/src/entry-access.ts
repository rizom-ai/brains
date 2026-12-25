import type { FieldDescriptor, TypeSchema } from "./api";

const ACCESS_FIELDS = new Set(["forGroup", "visibility"]);

/**
 * A type's schema as one open entry is edited: with the entry's own Access
 * fields where the server gave any, such as a group's entry, which is only
 * kept with the group or moved to a wider level.
 */
export function withEntryAccess(
  schema: TypeSchema | null,
  accessFields: FieldDescriptor[] | undefined,
): TypeSchema | null {
  return schema && accessFields
    ? {
        ...schema,
        fields: [
          ...schema.fields.filter(({ name }) => !ACCESS_FIELDS.has(name)),
          ...accessFields,
        ],
      }
    : schema;
}
