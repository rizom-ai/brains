import { z } from "@brains/utils/zod";
import { agentEventActionSchema, type AgentEventAction } from "./agent-action";
import { chatCardSchema } from "./chat-cards";
import { chatIdSchema, type Loose, type Strict } from "./chat-field-schemas";

export type ChatEventAction = AgentEventAction;
export const chatEventActionSchema: typeof agentEventActionSchema =
  agentEventActionSchema;

const chatPendingConfirmationSchema: z.ZodObject<{
  id: z.ZodString;
  toolCallId: z.ZodOptional<z.ZodString>;
  toolName: z.ZodString;
  summary: z.ZodString;
  completionSummary: z.ZodOptional<z.ZodString>;
  preview: z.ZodOptional<z.ZodString>;
  args: z.ZodUnknown;
}> = z.object({
  id: chatIdSchema,
  toolCallId: chatIdSchema.optional(),
  toolName: z.string().trim().min(1).max(256),
  summary: z.string().max(4_096),
  completionSummary: z.string().max(4_096).optional(),
  preview: z.string().max(100_000).optional(),
  args: z.unknown(),
});

export const chatToolResultSchema: z.ZodObject<{
  toolName: z.ZodString;
  args: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  jobId: z.ZodOptional<z.ZodString>;
  data: z.ZodOptional<z.ZodUnknown>;
  error: z.ZodOptional<
    z.ZodObject<{
      message: z.ZodString;
      code: z.ZodOptional<z.ZodString>;
    }>
  >;
}> = z.object({
  toolName: z.string().trim().min(1).max(256),
  args: z.record(z.string(), z.unknown()).optional(),
  jobId: chatIdSchema.optional(),
  data: z.unknown().optional(),
  error: z
    .object({
      message: z.string().max(4_096),
      code: z.string().trim().min(1).max(256).optional(),
    })
    .optional(),
});

export const chatActionResponseSchema: Loose<{
  text: z.ZodString;
  toolResults: z.ZodOptional<z.ZodArray<typeof chatToolResultSchema>>;
  cards: z.ZodOptional<z.ZodArray<typeof chatCardSchema>>;
  pendingConfirmations: z.ZodOptional<
    z.ZodArray<typeof chatPendingConfirmationSchema>
  >;
  usage: z.ZodObject<{
    promptTokens: z.ZodNumber;
    completionTokens: z.ZodNumber;
    totalTokens: z.ZodNumber;
  }>;
}> = z.looseObject({
  text: z.string().max(1_000_000),
  toolResults: z.array(chatToolResultSchema).max(100).optional(),
  cards: z.array(chatCardSchema).max(100).optional(),
  pendingConfirmations: z
    .array(chatPendingConfirmationSchema)
    .max(100)
    .optional(),
  usage: z.object({
    promptTokens: z.number().int().nonnegative(),
    completionTokens: z.number().int().nonnegative(),
    totalTokens: z.number().int().nonnegative(),
  }),
});

export type ChatActionResponse = z.output<typeof chatActionResponseSchema>;

export const chatActionRequestSchema: Strict<{
  conversationId: z.ZodString;
  action: typeof agentEventActionSchema;
}> = z
  .object({
    conversationId: chatIdSchema,
    action: agentEventActionSchema,
  })
  .strict();

export type ChatActionRequest = z.output<typeof chatActionRequestSchema>;
