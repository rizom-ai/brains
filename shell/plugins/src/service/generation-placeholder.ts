import {
  internalFullScope,
  type BaseEntity,
  type GenerationState,
  type IEntityService,
} from "@brains/entity-service";
import { computeContentHash } from "@brains/utils/hash";
import { parseMarkdown } from "@brains/utils/markdown";
import { z } from "@brains/utils/zod";

/**
 * The entry a queued generation is to fill, as it stood when the job was
 * queued. Its fields may change while it waits, and the fill keeps them; its
 * text and its status may not, or a person has taken the entry over.
 */
export const generationPlaceholderSchema: z.ZodObject<{
  status: z.ZodOptional<z.ZodString>;
  bodyHash: z.ZodString;
}> = z.object({
  status: z.string().optional(),
  bodyHash: z.string(),
});

export type GenerationPlaceholder = z.output<
  typeof generationPlaceholderSchema
>;

/** The placeholder an entry is, from the entry read as stored. */
export function placeholderOf(
  entity: Pick<BaseEntity, "content" | "metadata">,
): GenerationPlaceholder {
  const status = entity.metadata["status"];
  return {
    ...(typeof status === "string" && { status }),
    bodyHash: computeContentHash(parseMarkdown(entity.content).content.trim()),
  };
}

/** The placeholder a job being queued is to fill, or none when it is gone. */
export async function readPlaceholder(
  entityService: Pick<IEntityService, "getEntity">,
  entityType: string,
  id: string,
): Promise<GenerationPlaceholder | undefined> {
  const entity = await entityService.getEntity({
    entityType,
    id,
    visibilityScope: internalFullScope(
      "note what a generation is to fill; only its status and a hash of its text are kept",
    ),
    source: true,
  });
  return entity ? placeholderOf(entity) : undefined;
}

/**
 * Where the placeholder a job was given is by now: taken over once its text
 * or its status is another, but for an earlier attempt of the job having
 * marked it failed, which changes its status alone.
 */
export function placeholderState(
  entity: Pick<BaseEntity, "content" | "metadata">,
  placeholder: GenerationPlaceholder,
): GenerationState {
  const current = placeholderOf(entity);
  if (current.bodyHash !== placeholder.bodyHash) return "takenOver";
  if (current.status === "failed") return "failed";
  return current.status === placeholder.status ? "waiting" : "takenOver";
}
