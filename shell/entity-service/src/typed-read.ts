import type { BaseEntity, EntitySchema } from "./types";

/**
 * An entity read through a type's own schema. No type's schema names who
 * made a record, which the entity service owns, so the parse drops it and
 * it is put back here.
 */
export function readAs<T extends BaseEntity>(
  schema: EntitySchema<T>,
  entity: BaseEntity,
): T {
  const parsed = schema.parse(entity);
  return entity.createdBy ? { ...parsed, createdBy: entity.createdBy } : parsed;
}
