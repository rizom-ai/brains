import { editableFieldsOf } from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";
import { isRawEntityType } from "./config";
import type { StudioContext } from "./studio-context";

/**
 * Whether a person can write a new entry of a type in the editor's form. A
 * form takes no value for a field it only shows or leaves out, such as when
 * a link was captured or which brain an agent is, so a type that cannot do
 * without one is made by the brain or on a page of its own.
 */
export function isWrittenInForm(
  context: StudioContext,
  entityType: string,
): boolean {
  if (isRawEntityType(entityType, context.entities)) return true;
  return [
    context.entities.getEffectiveFrontmatterSchema(entityType),
    context.shapes.bodyFields(entityType)?.schema,
  ].every((schema) => {
    if (!schema) return true;
    const taken = editableFieldsOf(schema).shape;
    return Object.entries(schema.shape).every(
      ([name, field]) =>
        Object.hasOwn(taken, name) || z.safeParse(field, undefined).success,
    );
  });
}
