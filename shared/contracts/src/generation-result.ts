import { z } from "@brains/utils/zod";

/**
 * Base result schema for generation job handlers.
 * Extend with .extend() for plugin-specific fields (title, slug, etc.).
 */
export const generationResultSchema: z.ZodObject<{
  success: z.ZodBoolean;
  entityId: z.ZodOptional<z.ZodString>;
  error: z.ZodOptional<z.ZodString>;
  refused: z.ZodOptional<z.ZodLiteral<true>>;
}> = z.object({
  success: z.boolean(),
  entityId: z.string().optional(),
  error: z.string().optional(),
  /** Its write was refused, and another try changes nothing. */
  refused: z.literal(true).optional(),
});

export type GenerationResult = z.output<typeof generationResultSchema>;
