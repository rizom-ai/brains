import { z } from "@brains/utils/zod";
import { keptTargetsSchema } from "./kept-targets";

/**
 * Schema for sort field
 */
const sortFieldSchema: z.ZodObject<{
  field: z.ZodString;
  direction: z.ZodEnum<{ asc: "asc"; desc: "desc" }>;
  nullsFirst: z.ZodOptional<z.ZodBoolean>;
  nullsLast: z.ZodOptional<z.ZodBoolean>;
}> = z.object({
  field: z.string(),
  direction: z.enum(["asc", "desc"]),
  nullsFirst: z.boolean().optional(),
  nullsLast: z.boolean().optional(),
});

/**
 * Schema for list entities options
 */
export const listOptionsSchema: z.ZodObject<{
  limit: z.ZodOptional<z.ZodNumber>;
  offset: z.ZodDefault<z.ZodOptional<z.ZodNumber>>;
  sortFields: z.ZodOptional<z.ZodArray<typeof sortFieldSchema>>;
  filter: z.ZodOptional<
    z.ZodObject<{
      ids: z.ZodOptional<z.ZodReadonly<z.ZodArray<z.ZodString>>>;
      afterId: z.ZodOptional<z.ZodString>;
      metadata: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
      metadataPrefix: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
      metadataIncludes: z.ZodOptional<
        z.ZodRecord<z.ZodString, z.ZodRecord<z.ZodString, z.ZodString>>
      >;
      currentOnly: z.ZodOptional<z.ZodBoolean>;
      contentContains: z.ZodOptional<z.ZodString>;
      visibility: z.ZodOptional<
        z.ZodEnum<{
          public: "public";
          shared: "shared";
          restricted: "restricted";
        }>
      >;
      visibilityScope: z.ZodOptional<
        z.ZodEnum<{
          public: "public";
          shared: "shared";
          restricted: "restricted";
        }>
      >;
      keptTargets: z.ZodOptional<typeof keptTargetsSchema>;
    }>
  >;
  publishedOnly: z.ZodOptional<z.ZodBoolean>;
  signal: z.ZodOptional<z.ZodCustom<AbortSignal>>;
  source: z.ZodOptional<z.ZodBoolean>;
}> = z.object({
  limit: z.number().int().positive().optional(),
  offset: z.number().int().min(0).optional().default(0),
  sortFields: z.array(sortFieldSchema).optional(),
  filter: z
    .object({
      ids: z.array(z.string()).max(500).readonly().optional(),
      afterId: z.string().optional(),
      metadata: z.record(z.string(), z.unknown()).optional(),
      /** String metadata fields that start with a prefix, found by range. */
      metadataPrefix: z.record(z.string(), z.string().min(1)).optional(),
      /** Array metadata fields holding an element with all these string fields. */
      metadataIncludes: z
        .record(z.string(), z.record(z.string(), z.string()))
        .optional(),
      currentOnly: z.boolean().optional(),
      contentContains: z.string().max(200).optional(),
      visibility: z.enum(["public", "shared", "restricted"]).optional(),
      visibilityScope: z.enum(["public", "shared", "restricted"]).optional(),
      keptTargets: keptTargetsSchema.optional(),
    })
    .optional(),
  /** Filter to only entities with metadata.status = "published" */
  publishedOnly: z.boolean().optional(),
  signal: z.instanceof(AbortSignal).optional(),
  source: z.boolean().optional(),
});

export type ListOptions = z.input<typeof listOptionsSchema>;
