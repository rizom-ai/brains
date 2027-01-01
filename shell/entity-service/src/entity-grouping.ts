import { z } from "@brains/utils/zod";
import { canonicalContentVisibilitySchema } from "@brains/contracts";
import { keptTargetsSchema } from "./kept-targets";

import {
  GROUPING_MAX_PAGE_LIMIT,
  GROUPING_PAGE_LIMIT,
  groupingKeySchema,
  groupingSearchSchema,
  groupingSortSchema,
  groupingUsageSelectionSchema,
  groupingValueSchema,
} from "@brains/contracts/entity-grouping";

export {
  type EntityGrouping,
  type GroupingSort,
  entityGroupingSchema,
  GROUPING_MAX_PAGE_LIMIT,
  GROUPING_PAGE_LIMIT,
  groupingKeySchema,
  groupingSearchSchema,
  groupingSortSchema,
  groupingValueSchema,
} from "@brains/contracts/entity-grouping";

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
  values: groupingUsageSelectionSchema.shape.values,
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
