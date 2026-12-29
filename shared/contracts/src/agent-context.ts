import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

type AgentContextPermissionLevelSchema = z.ZodEnum<{
  admin: "admin";
  trusted: "trusted";
  public: "public";
}>;

export const agentContextPermissionLevelSchema: AgentContextPermissionLevelSchema =
  z.enum(["admin", "trusted", "public"]);

export type AgentContextPermissionLevel = z.output<
  typeof agentContextPermissionLevelSchema
>;

type AgentContextRequestSchema = z.ZodObject<{
  confirmedAction: z.ZodOptional<
    z.ZodObject<{
      toolName: z.ZodString;
      action: z.ZodString;
      itemId: z.ZodString;
    }>
  >;
  phase: z.ZodOptional<z.ZodLiteral<"confirmation">>;
  conversationId: z.ZodString;
  message: z.ZodString;
  interfaceType: z.ZodString;
  channelId: z.ZodOptional<z.ZodString>;
  channelName: z.ZodOptional<z.ZodString>;
  userPermissionLevel: AgentContextPermissionLevelSchema;
}>;

export const agentContextRequestSchema: AgentContextRequestSchema = z.object({
  /** An approved action just succeeded. Supply conversational guidance, not work to execute. */
  phase: z.literal("confirmation").optional(),
  /** A single applied item. `message` is its original request. Never include approval tokens or raw arguments. */
  confirmedAction: z
    .object({
      toolName: z.string().min(1),
      action: z.string().min(1),
      itemId: z.string().min(1),
    })
    .optional(),
  conversationId: z.string().min(1),
  message: z.string(),
  interfaceType: z.string().min(1),
  channelId: z.string().optional(),
  channelName: z.string().optional(),
  userPermissionLevel: agentContextPermissionLevelSchema,
});

export type AgentContextRequest = z.output<typeof agentContextRequestSchema>;

/** A host-provided choice for a particular visit to a guide step. Not model input. */
const writeApprovalSchema: z.ZodObject<{
  step: z.ZodString;
  label: z.ZodString;
  targets: z.ZodArray<
    z.ZodObject<{
      toolName: z.ZodEnum<{
        system_create: "system_create";
        system_update: "system_update";
      }>;
      entityType: z.ZodString;
      id: z.ZodOptional<z.ZodString>;
    }>
  >;
}> = z.object({
  step: z.string().min(1),
  label: z.string().min(1),
  targets: z.array(
    z.object({
      toolName: z.enum(["system_create", "system_update"]),
      entityType: z.string(),
      id: z.string().optional(),
    }),
  ),
});

type AgentContextItemSchema = z.ZodObject<{
  writeApproval: z.ZodOptional<typeof writeApprovalSchema>;
  id: z.ZodString;
  source: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  content: z.ZodString;
  provenance: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
}>;

export const agentContextItemSchema: AgentContextItemSchema = z.object({
  writeApproval: writeApprovalSchema.optional(),
  id: z.string().min(1),
  source: z.string().min(1),
  title: z.string().optional(),
  content: z.string().min(1),
  provenance: z.record(z.string(), z.unknown()).optional(),
});

export type AgentContextItem = z.output<typeof agentContextItemSchema>;

type AgentContextResponseSchema = z.ZodObject<{
  items: z.ZodDefault<z.ZodArray<AgentContextItemSchema>>;
}>;

export const agentContextResponseSchema: AgentContextResponseSchema = z.object({
  items: z.array(agentContextItemSchema).default([]),
});

export type AgentContextResponse = z.output<typeof agentContextResponseSchema>;
export type AgentContextResponseInput = z.input<
  typeof agentContextResponseSchema
>;

type AgentContextAnswerSchema = z.ZodObject<{
  items: z.ZodPipe<
    z.ZodDefault<z.ZodArray<z.ZodUnknown>>,
    z.ZodTransform<AgentContextItem[], unknown[]>
  >;
}>;

/**
 * A provider's answer, read leniently: an item that fails validation (an
 * empty excerpt failing `content.min(1)`, say) is dropped, and never costs
 * the turn the rest of the provider's retrieved memory.
 */
export const agentContextAnswerSchema: AgentContextAnswerSchema = z.object({
  items: z
    .array(z.unknown())
    .default([])
    .transform((items) =>
      items.flatMap((item) => {
        const parsed = agentContextItemSchema.safeParse(item);
        return parsed.success ? [parsed.data] : [];
      }),
    ),
});

/** Gather context for an agent turn from every plugin that keeps some. */
export const agentContextContract: BusContract<
  AgentContextRequestSchema,
  AgentContextAnswerSchema,
  "collect"
> = defineBusContract({
  channel: "agent:context:request",
  request: agentContextRequestSchema,
  response: agentContextAnswerSchema,
  delivery: "collect",
});
