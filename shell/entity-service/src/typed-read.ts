import type { BaseEntity, EntitySchema } from "./types";

/**
 * An entity read through a type's own schema. No type's schema names who
 * made a record or who last changed it, which the entity service owns, so
 * the parse drops them and they are put back here.
 */
export function readAs<T extends BaseEntity>(
  schema: EntitySchema<T>,
  entity: BaseEntity,
): T {
  const parsed = schema.parse(entity);
  return entity.createdBy || entity.updatedBy
    ? {
        ...parsed,
        ...(entity.createdBy && { createdBy: entity.createdBy }),
        ...(entity.updatedBy && { updatedBy: entity.updatedBy }),
      }
    : parsed;
}
