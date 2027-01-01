import { z } from "@brains/utils/zod";
import {
  addDuplicateIssues,
  type OperatorIssueContext,
} from "./operator-schema-refinements";
import {
  operatorIdentifierSchema as identifierSchema,
  operatorLabelSchema as labelSchema,
} from "./operator-view-bounds";
import type {
  RuntimeOperatorQueryBlock,
  RuntimeOperatorQueryControl,
  RuntimeOperatorQueryDefinition,
} from "./operator-view-runtime-types";

const queryKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z][a-zA-Z0-9_.-]*$/);
const queryOptionSchema = z
  .object({
    value: identifierSchema,
    label: labelSchema,
    count: z.number().int().nonnegative().optional(),
  })
  .strict();
export const queryControlSchema: z.ZodType<
  RuntimeOperatorQueryControl,
  unknown
> = z
  .object({
    key: queryKeySchema,
    label: labelSchema,
    value: identifierSchema.optional(),
    allLabel: labelSchema.optional(),
    allFirst: z.boolean().optional(),
    // Every choice there is: one left out could not be made.
    options: z.array(queryOptionSchema),
  })
  .strict();
const querySearchSchema = z
  .object({
    key: queryKeySchema,
    label: labelSchema,
    value: z.string().optional(),
    placeholder: labelSchema.optional(),
  })
  .strict();
const queryDefinitionSchema = z
  .object({
    search: querySearchSchema.optional(),
    controls: z.array(queryControlSchema).max(20),
    pagination: z
      .object({
        offset: z.number().int().nonnegative(),
        limit: z.number().int().min(1).max(100),
        total: z.number().int().nonnegative(),
        label: labelSchema.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

function refineQueryControls(
  query: z.output<typeof queryDefinitionSchema>,
  context: OperatorIssueContext,
): void {
  const keys = addDuplicateIssues(
    context,
    query.controls,
    (control) => control.key,
    { label: "Query key", path: ["controls", "key"] },
  );
  // The search writes one key of the same query as the choices.
  if (query.search && keys.has(query.search.key)) {
    context.addIssue({
      code: "custom",
      message: `Query key "${query.search.key}" is duplicated`,
      path: ["search", "key"],
    });
  }
}

export const queryBlockSchema: z.ZodType<RuntimeOperatorQueryBlock, unknown> =
  queryDefinitionSchema
    .extend({
      type: z.literal("query"),
      id: identifierSchema,
    })
    .strict()
    .superRefine(refineQueryControls);

export const tableQuerySchema: z.ZodType<
  RuntimeOperatorQueryDefinition,
  unknown
> = queryDefinitionSchema.superRefine(refineQueryControls);
