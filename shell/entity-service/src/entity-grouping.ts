import { z } from "@brains/utils/zod";
import { canonicalContentVisibilitySchema } from "@brains/contracts";
import { keptTargetsSchema } from "./kept-targets";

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

export const queryGroupingCatalogSchema: z.ZodObject<{
  grouping: z.ZodString;
  entityTypes: z.ZodArray<z.ZodString>;
  visibilityScope: z.ZodOptional<typeof canonicalContentVisibilitySchema>;
  keptTargets: z.ZodOptional<typeof keptTargetsSchema>;
  limit: z.ZodDefault<z.ZodNumber>;
  offset: z.ZodDefault<z.ZodNumber>;
  signal: z.ZodOptional<z.ZodCustom<AbortSignal, AbortSignal>>;
}> = z.object({
  grouping: groupingKeySchema,
  /** Required caller-admitted set; it can only narrow the declared types. */
  entityTypes: z.array(z.string().min(1)).max(100),
  visibilityScope: canonicalContentVisibilitySchema.optional(),
  /** Restricted records kept for the reader's groups, admitted beside the scope. */
  keptTargets: keptTargetsSchema.optional(),
  limit: z
    .number()
    .int()
    .min(1)
    .max(GROUPING_MAX_PAGE_LIMIT)
    .default(GROUPING_PAGE_LIMIT),
  offset: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
  signal: z.instanceof(AbortSignal).optional(),
});

export const queryGroupingMembersSchema: z.ZodObject<{
  grouping: z.ZodString;
  entityTypes: z.ZodArray<z.ZodString>;
  visibilityScope: z.ZodOptional<typeof canonicalContentVisibilitySchema>;
  keptTargets: z.ZodOptional<typeof keptTargetsSchema>;
  limit: z.ZodDefault<z.ZodNumber>;
  offset: z.ZodDefault<z.ZodNumber>;
  signal: z.ZodOptional<z.ZodCustom<AbortSignal, AbortSignal>>;
  value: z.ZodString;
  q: z.ZodOptional<z.ZodString>;
  sort: z.ZodDefault<typeof groupingSortSchema>;
  source: z.ZodOptional<z.ZodBoolean>;
}> = queryGroupingCatalogSchema.extend({
  value: groupingValueSchema,
  q: groupingSearchSchema.optional(),
  sort: groupingSortSchema.default("updated-desc"),
  /** Members read as stored, as `source` reads elsewhere. */
  source: z.boolean().optional(),
});

/** Usage is a distinct entry total plus counts for a bounded set of exact values. */
export const queryGroupingUsageSchema: z.ZodObject<{
  grouping: z.ZodString;
  entityTypes: z.ZodArray<z.ZodString>;
  visibilityScope: z.ZodOptional<typeof canonicalContentVisibilitySchema>;
  keptTargets: z.ZodOptional<typeof keptTargetsSchema>;
  signal: z.ZodOptional<z.ZodCustom<AbortSignal, AbortSignal>>;
  values: z.ZodDefault<z.ZodArray<z.ZodString>>;
}> = queryGroupingCatalogSchema.omit({ limit: true, offset: true }).extend({
  values: z.array(groupingValueSchema).max(GROUPING_MAX_PAGE_LIMIT).default([]),
});
export type QueryGroupingUsageRequest = z.input<
  typeof queryGroupingUsageSchema
>;
export interface EntityGroupingUsage {
  /** Entries with at least one text membership, including values outside a list. */
  entries: number;
  /** Request order and literals preserved; unused values have a zero count. */
  values: Array<{ value: string; count: number }>;
}

export type QueryGroupingCatalogRequest = z.input<
  typeof queryGroupingCatalogSchema
>;
export type QueryGroupingMembersRequest = z.input<
  typeof queryGroupingMembersSchema
>;

export interface EntityGroupingCatalog {
  values: Array<{ value: string; count: number }>;
  total: number;
}
export const GROUPING_RESERVED_FIELDS: ReadonlySet<string> = new Set([
  "id",
  "entityType",
  "entity-type",
  "content",
  "contentHash",
  "content-hash",
  "created",
  "updated",
  "visibility",
  "groups",
  "fromBrains",
  "metadata",
  "__proto__",
  "constructor",
  "prototype",
]);
