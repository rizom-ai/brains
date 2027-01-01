import { z } from "@brains/utils/zod";
import type { SourceActionControl } from "./operator-action-normalization";
import { operatorFieldControlSchema } from "./operator-field-contract";
import type { StudioBlockSource } from "./operator-studio-source-types";
import {
  operatorIdentifierSchema as identifierSchema,
  operatorLabelSchema as labelSchema,
  operatorTextSchema as textSchema,
} from "./operator-view-bounds";
import type { AnyWorkspaceActionDefinition } from "./workspace-action-definition-contract";

function isWorkspaceActionDefinition(
  value: unknown,
): value is AnyWorkspaceActionDefinition {
  return (
    value !== null &&
    typeof value === "object" &&
    "kind" in value &&
    value.kind === "rizom-workspace-action" &&
    "name" in value &&
    typeof value.name === "string" &&
    "input" in value &&
    typeof value.input === "object" &&
    value.input !== null &&
    "safeParse" in value.input &&
    typeof value.input.safeParse === "function"
  );
}

const workspaceActionDefinitionSchema = z.custom<AnyWorkspaceActionDefinition>(
  isWorkspaceActionDefinition,
  { message: "Expected a workspace action definition" },
);

const capabilityDefinitionSchema = z
  .object({
    id: identifierSchema,
    label: labelSchema,
    description: textSchema.optional(),
    confirmation: z.literal("prepared").optional(),
  })
  .strict();
const actionFormOptionSchema = z
  .object({ value: identifierSchema, label: labelSchema })
  .strict();
// Every choice there is: one left out could not be made.
const actionFormOptionsSchema = z.array(actionFormOptionSchema).min(1);
const actionFormFieldSchema = z
  .object({
    label: labelSchema,
    control: operatorFieldControlSchema,
    hint: textSchema.optional(),
    // A form may require what its schema leaves optional, never the reverse.
    required: z.literal(true).optional(),
    secret: z.boolean().optional(),
    options: actionFormOptionsSchema.optional(),
    labelBy: z
      .object({
        field: identifierSchema,
        values: actionFormOptionsSchema,
      })
      .strict()
      .optional(),
  })
  .strict();
const actionFormSchema = z
  .object({
    presentation: z.enum(["inline", "disclosure", "in-place"]).optional(),
    submitLabel: labelSchema.optional(),
    fields: z.record(identifierSchema, actionFormFieldSchema),
  })
  .strict();
const actionResultFieldSchema = z
  .object({
    label: labelSchema,
    copyable: z.boolean().optional(),
    sensitive: z.boolean().optional(),
  })
  .strict();
const actionResultSchema = z
  .object({
    title: labelSchema,
    fields: z.record(identifierSchema, actionResultFieldSchema),
  })
  .strict();

/** The shape stays visible: a matrix card's action extends it. */
export const sourceActionControlSchema: z.ZodObject<
  {
    action: z.ZodCustom<
      AnyWorkspaceActionDefinition,
      AnyWorkspaceActionDefinition
    >;
    input: z.ZodOptional<z.ZodUnknown>;
    form: z.ZodOptional<
      z.ZodType<NonNullable<SourceActionControl["form"]>, unknown>
    >;
    result: z.ZodOptional<
      z.ZodType<NonNullable<SourceActionControl["result"]>, unknown>
    >;
    capability: z.ZodOptional<
      z.ZodType<NonNullable<SourceActionControl["capability"]>, unknown>
    >;
    label: z.ZodOptional<z.ZodString>;
    disabled: z.ZodOptional<z.ZodBoolean>;
    destructive: z.ZodOptional<z.ZodBoolean>;
  },
  z.core.$strict
> = z
  .object({
    action: workspaceActionDefinitionSchema,
    input: z.unknown().optional(),
    form: actionFormSchema.optional(),
    result: actionResultSchema.optional(),
    capability: capabilityDefinitionSchema.optional(),
    label: labelSchema.optional(),
    disabled: z.boolean().optional(),
    destructive: z.boolean().optional(),
  })
  .strict();

export const studioActionBlockSchema: z.ZodType<
  Extract<StudioBlockSource, { readonly type: "action" }>,
  unknown
> = sourceActionControlSchema.extend({
  type: z.literal("action"),
  id: identifierSchema.optional(),
});

export const studioActionsBlockSchema: z.ZodType<
  Extract<StudioBlockSource, { readonly type: "actions" }>,
  unknown
> = z
  .object({
    type: z.literal("actions"),
    id: identifierSchema.optional(),
    items: z.array(sourceActionControlSchema).max(30),
  })
  .strict();
