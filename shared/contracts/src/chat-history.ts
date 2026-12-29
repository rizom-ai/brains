import { z } from "@brains/utils/zod";
import { askedBeforeSchema } from "./agent-response";
import { assistantTurnSchema } from "./assistant-turn";
import { chatCardSchema } from "./chat-cards";
import {
  chatIdSchema,
  chatTimestampSchema,
  type Loose,
} from "./chat-field-schemas";
import { playbookProgressSchema } from "./playbook-progress";

export const chatHistoryAttachmentSourceSchema: Loose<{
  kind: z.ZodString;
  id: z.ZodString;
}> = z.looseObject({
  kind: z.string().trim().min(1).max(64),
  id: chatIdSchema,
});

export type ChatHistoryAttachmentSource = z.output<
  typeof chatHistoryAttachmentSourceSchema
>;

export const chatHistoryAttachmentSchema: Loose<{
  kind: z.ZodLiteral<"text">;
  filename: z.ZodString;
  mediaType: z.ZodString;
  sizeBytes: z.ZodNumber;
  createdAt: z.ZodString;
  source: z.ZodOptional<typeof chatHistoryAttachmentSourceSchema>;
}> = z.looseObject({
  kind: z.literal("text"),
  filename: z.string().trim().min(1).max(255),
  mediaType: z.string().trim().min(1).max(255),
  sizeBytes: z.number().int().nonnegative(),
  createdAt: chatTimestampSchema,
  source: chatHistoryAttachmentSourceSchema.optional(),
});

export type ChatHistoryAttachment = z.output<
  typeof chatHistoryAttachmentSchema
>;

export const chatHistoryMessageSchema: Loose<{
  id: z.ZodString;
  role: z.ZodEnum<{ user: "user"; assistant: "assistant" }>;
  content: z.ZodString;
  toolCalls: typeof assistantTurnSchema.shape.toolCalls;
  attachments: z.ZodOptional<z.ZodArray<typeof chatHistoryAttachmentSchema>>;
  cards: z.ZodOptional<z.ZodArray<typeof chatCardSchema>>;
  askedBefore: z.ZodOptional<typeof askedBeforeSchema>;
  author: z.ZodOptional<z.ZodString>;
  onlyYou: z.ZodOptional<z.ZodBoolean>;
  fromBrains: z.ZodOptional<z.ZodArray<z.ZodString>>;
}> = z.looseObject({
  id: chatIdSchema,
  role: z.enum(["user", "assistant"]),
  content: z.string().max(1_000_000),
  toolCalls: assistantTurnSchema.shape.toolCalls,
  attachments: z.array(chatHistoryAttachmentSchema).max(100).optional(),
  cards: z.array(chatCardSchema).max(100).optional(),
  /** A published FAQ gave this reply in the model's place. */
  askedBefore: askedBeforeSchema.optional(),
  /** Who wrote it, when that is not the reader. */
  author: z.string().min(1).optional(),
  /** Left out for the others who read this chat. */
  onlyYou: z.boolean().optional(),
  /** The brains whose shared content an answer may hold, by domain. */
  fromBrains: z.array(z.string()).optional(),
});

export type ChatHistoryMessage = z.output<typeof chatHistoryMessageSchema>;

export const chatMessagesResponseSchema: Loose<{
  messages: z.ZodArray<typeof chatHistoryMessageSchema>;
  playbook: z.ZodOptional<typeof playbookProgressSchema>;
}> = z.looseObject({
  messages: z.array(chatHistoryMessageSchema).max(100),
  playbook: playbookProgressSchema.optional(),
});

export type ChatMessagesResponse = z.output<typeof chatMessagesResponseSchema>;
