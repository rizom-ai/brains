/** The data shapes of the read tools' results, shared by every reader of a turn's steps. */
import { z } from "@brains/utils/zod";

export const sourceEntitySchema: z.ZodObject<
  {
    id: z.ZodString;
    entityType: z.ZodString;
    content: z.ZodOptional<z.ZodString>;
    metadata: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  },
  z.core.$loose
> = z.looseObject({
  id: z.string().min(1),
  entityType: z.string().min(1),
  content: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});
const entitySearchResultSchema: z.ZodObject<
  {
    entity: typeof sourceEntitySchema;
    score: z.ZodOptional<z.ZodNumber>;
    excerpt: z.ZodOptional<z.ZodString>;
  },
  z.core.$loose
> = z.looseObject({
  entity: sourceEntitySchema,
  score: z.number().finite().optional(),
  excerpt: z.string().optional(),
});
export const searchToolDataSchema: z.ZodObject<
  { results: z.ZodArray<typeof entitySearchResultSchema> },
  z.core.$strip
> = z.object({
  results: z.array(entitySearchResultSchema),
});
export const getToolDataSchema: z.ZodObject<
  { entity: typeof sourceEntitySchema },
  z.core.$strip
> = z.object({
  entity: sourceEntitySchema,
});
/** A tool that attributes its own sources, such as the network's answers. */
export const toolSourcesDataSchema: z.ZodObject<
  { sources: z.ZodArray<z.ZodUnknown> },
  z.core.$strip
> = z.object({
  sources: z.array(z.unknown()),
});
export const listToolDataSchema: z.ZodObject<
  { entities: z.ZodArray<typeof sourceEntitySchema> },
  z.core.$strip
> = z.object({
  entities: z.array(sourceEntitySchema),
});
