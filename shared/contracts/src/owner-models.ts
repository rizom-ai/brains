import { z } from "@brains/utils/zod";
import {
  reasoningEffortSchema,
  type ReasoningEffort,
} from "./reasoning-effort";

export const modelRoles = [
  "model",
  "embeddingModel",
  "reasoningEffort",
  "answerModel",
  "visionModel",
  "imageModel",
] as const;
export type ModelRole = (typeof modelRoles)[number];
export type ModelChoices = Partial<
  Record<Exclude<ModelRole, "reasoningEffort">, string | undefined>
> & { reasoningEffort?: ReasoningEffort | undefined };
export type ModelPolicy = Partial<Record<ModelRole, string[] | undefined>> & {
  allowRestart?: boolean | undefined;
};
const model = z
  .string()
  .max(180)
  .regex(/^(openai|google|anthropic|local):[a-zA-Z0-9][a-zA-Z0-9._:/-]*$/);
const local = model.refine((id) => id.startsWith("local:"));
const image = model.refine((id) => !id.startsWith("anthropic:"));
const lists = (
  schema: z.ZodType<string>,
): z.ZodOptional<z.ZodArray<z.ZodType<string>>> =>
  z.array(schema).min(1).max(50).optional();
export const modelPolicySchema: z.ZodType<ModelPolicy> = z
  .strictObject({
    allowRestart: z.boolean().optional(),
    model: lists(
      z.union([
        model,
        z.enum(["openai:*", "anthropic:*", "google:*", "local:*"]),
      ]),
    ),
    embeddingModel: lists(z.union([model, z.enum(["openai:*", "local:*"])])),
    reasoningEffort: lists(reasoningEffortSchema),
    answerModel: lists(local),
    visionModel: lists(local),
    imageModel: lists(z.union([image, z.enum(["openai:*", "google:*"])])),
  })
  .refine((policy) => modelRoles.some((role) => policy[role]?.length));
export const modelChoicesSchema: z.ZodType<ModelChoices> = z.strictObject({
  model: model.optional(),
  embeddingModel: model.optional(),
  reasoningEffort: reasoningEffortSchema.optional(),
  answerModel: local.optional(),
  visionModel: local.optional(),
  imageModel: image.optional(),
});
export const modelsPath = "/api/owner/models";
export interface ModelChange {
  revision: number;
  choices: ModelChoices;
  confirmRebuild?: string | undefined;
}
export const modelChangeSchema: z.ZodType<ModelChange> = z.strictObject({
  revision: z.number().int().nonnegative(),
  choices: modelChoicesSchema,
  confirmRebuild: z.string().max(256).optional(),
});
export interface ModelView {
  revision: number;
  writable: boolean;
  pending: boolean;
  canRestart?: boolean | undefined;
  choices: ModelChoices;
  roles: {
    role: ModelRole;
    running: string;
    fallback: string;
    options: { id: string; unavailable?: string | undefined }[];
    discover?: string[] | undefined;
  }[];
  providers: {
    id: string;
    label: string;
    access: "operator" | "owner" | "missing" | "paused";
  }[];
  index?:
    | {
        ready: boolean;
        embeddedEntities: number;
        embeddableEntities: number;
        failedEmbeddings: number;
      }
    | undefined;
}
const count = z.number().int().nonnegative();
export const modelCatalogRequestSchema: z.ZodType<{
  action: "catalog";
  revision: number;
  role: ModelRole;
}> = z.strictObject({
  action: z.literal("catalog"),
  revision: count,
  role: z.enum(modelRoles),
});
export interface ModelCatalog {
  ids: string[];
  failed: string[];
}
export const modelCatalogSchema: z.ZodType<ModelCatalog> = z.strictObject({
  ids: z.array(model),
  failed: z.array(z.string()),
});
export const modelViewSchema: z.ZodType<ModelView> = z.strictObject({
  revision: count,
  writable: z.boolean(),
  pending: z.boolean(),
  canRestart: z.boolean().optional(),
  choices: modelChoicesSchema,
  roles: z.array(
    z.strictObject({
      role: z.enum(modelRoles),
      running: z.string(),
      fallback: z.string(),
      discover: z.array(z.string()).optional(),
      options: z.array(
        z.strictObject({ id: z.string(), unavailable: z.string().optional() }),
      ),
    }),
  ),
  providers: z.array(
    z.strictObject({
      id: z.string(),
      label: z.string(),
      access: z.enum(["operator", "owner", "missing", "paused"]),
    }),
  ),
  index: z
    .object({
      ready: z.boolean(),
      embeddedEntities: count,
      embeddableEntities: count,
      failedEmbeddings: count,
    })
    .optional(),
});
