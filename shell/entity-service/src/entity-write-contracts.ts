import { z } from "@brains/utils/zod";

/** null means create only if absent; a token means replace that incarnation. */
export const entityWriteConditionSchema: z.ZodObject<{
  expectedRevision: z.ZodNullable<z.ZodString>;
}> = z.object({
  expectedRevision: z.string().min(1).nullable(),
});

export type EntityWriteCondition = z.output<typeof entityWriteConditionSchema>;

/**
 * What a write's `content` holds. A `body` is the text under the header,
 * as a read hands it back: it is written as it is, whatever it opens with,
 * and no part of it is read as a header. A `document` is the whole stored
 * file, header and body, as a file sync, an import or a source read
 * (`source: true`) holds it: its header is read as the entity's fields.
 */
export const entityContentFormSchema: z.ZodEnum<{
  body: "body";
  document: "document";
}> = z.enum(["body", "document"]);

export type EntityContentForm = z.output<typeof entityContentFormSchema>;

export class EntityWriteConflictError extends Error {
  constructor(entityType: string, entityId: string) {
    super(`Entity write conflict: ${entityType}/${entityId}`);
    this.name = "EntityWriteConflictError";
  }
}
