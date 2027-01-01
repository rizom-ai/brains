import { z } from "@brains/utils/zod";

export const entityGroupingSchema: z.ZodObject<{
  key: z.ZodString;
  label: z.ZodString;
  field: z.ZodString;
  types: z.ZodArray<z.ZodString>;
  multiple: z.ZodOptional<z.ZodBoolean>;
  values: z.ZodOptional<z.ZodArray<z.ZodString>>;
}> = z.strictObject({
  key: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z][a-z0-9-]*$/),
  label: z.string().trim().min(1).max(100),
  field: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z][a-z0-9-]*$/),
  types: z
    .array(z.string().min(1).max(100))
    .min(1)
    .max(100)
    .refine(
      (types) => new Set(types).size === types.length,
      "Grouping types must be unique",
    ),
  /**
   * Whether a record may hold several values. Stated by whoever declares
   * the grouping and enforced by them: the registry only carries it, for
   * a reader that chooses a value on a record's behalf.
   */
  multiple: z.boolean().optional(),
  /**
   * The values a closed grouping allows; absent, the grouping is open.
   * Carried for readers, as `multiple` is, and enforced by its declarer.
   */
  values: z.array(z.string().min(1)).min(1).optional(),
});
export type EntityGrouping = z.infer<typeof entityGroupingSchema>;

/** One ordering vocabulary, shared by the queries, the routes and the UI. */
export const groupingSortSchema: z.ZodEnum<{
  "updated-desc": "updated-desc";
  "updated-asc": "updated-asc";
  "created-desc": "created-desc";
  "created-asc": "created-asc";
}> = z.enum(["updated-desc", "updated-asc", "created-desc", "created-asc"]);
export type GroupingSort = z.infer<typeof groupingSortSchema>;

export const GROUPING_PAGE_LIMIT = 50;
export const GROUPING_MAX_PAGE_LIMIT = 100;
/** Bounds every grouping read, whoever builds the request. */
export const groupingKeySchema: z.ZodString = z.string().min(1).max(80);
export const groupingValueSchema: z.ZodString = z.string().max(10000);
export const groupingSearchSchema: z.ZodString = z.string().max(200);

/** HTTP and runtime requests accept the same bounded set of exact values. */
export const groupingUsageSelectionSchema: z.ZodObject<{
  grouping: z.ZodString;
  values: z.ZodDefault<z.ZodArray<z.ZodString>>;
}> = z.object({
  grouping: groupingKeySchema,
  values: z.array(groupingValueSchema).max(GROUPING_MAX_PAGE_LIMIT).default([]),
});
