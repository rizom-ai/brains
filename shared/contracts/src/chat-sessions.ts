import { z } from "@brains/utils/zod";
import {
  chatIdSchema,
  chatTimestampSchema,
  chatTitleSchema,
  type Loose,
  type Strict,
} from "./chat-field-schemas";

export const chatContextHandoffRequestSchema: Strict<{
  version: z.ZodLiteral<1>;
  sourceId: z.ZodString;
  itemId: z.ZodString;
  titleSeed: z.ZodString;
}> = z.strictObject({
  version: z.literal(1),
  sourceId: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9-]*$/)
    .max(64),
  itemId: z.string().trim().min(1).max(300),
  titleSeed: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .refine((value) => !/[\p{Cc}\p{Cf}]/u.test(value)),
});

export type ChatContextHandoffRequest = z.output<
  typeof chatContextHandoffRequestSchema
>;

export const chatSessionListQuerySchema: z.ZodObject<{
  query: z.ZodDefault<z.ZodString>;
  archived: z.ZodDefault<z.ZodBoolean>;
  offset: z.ZodDefault<z.ZodNumber>;
  limit: z.ZodDefault<z.ZodNumber>;
}> = z.object({
  query: z.string().trim().max(200).default(""),
  archived: z.boolean().default(false),
  offset: z
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER)
    .default(0),
  limit: z.number().int().min(1).max(100).default(25),
});
export type ChatSessionListQuery = z.input<typeof chatSessionListQuerySchema>;

export const chatSessionSchema: Loose<{
  id: z.ZodString;
  title: z.ZodString;
  lastActiveAt: z.ZodString;
  pendingApprovals: z.ZodOptional<z.ZodNumber>;
  match: z.ZodOptional<
    Strict<{ messageId: z.ZodString; excerpt: z.ZodString }>
  >;
  archived: z.ZodOptional<z.ZodBoolean>;
  contextHandoff: z.ZodOptional<typeof chatContextHandoffRequestSchema>;
}> = z.looseObject({
  id: chatIdSchema,
  title: chatTitleSchema,
  lastActiveAt: chatTimestampSchema,
  pendingApprovals: z.number().int().nonnegative().optional(),
  match: z
    .strictObject({ messageId: chatIdSchema, excerpt: z.string().max(200) })
    .optional(),
  archived: z.boolean().optional(),
  contextHandoff: chatContextHandoffRequestSchema.optional(),
});

export type ChatSession = z.output<typeof chatSessionSchema>;

export const chatSessionsResponseSchema: Loose<{
  sessions: z.ZodArray<typeof chatSessionSchema>;
}> = z.looseObject({
  sessions: z.array(chatSessionSchema).max(100),
});

export type ChatSessionsResponse = z.output<typeof chatSessionsResponseSchema>;

export const chatContextHandoffResponseSchema: Strict<{
  conversationId: z.ZodString;
}> = z.strictObject({
  conversationId: chatIdSchema,
});

export type ChatContextHandoffResponse = z.output<
  typeof chatContextHandoffResponseSchema
>;

export const branchChatSessionRequestSchema: Strict<{
  messageId: z.ZodString;
}> = z.strictObject({ messageId: chatIdSchema });

export const renameChatSessionRequestSchema: Strict<{
  title: z.ZodString;
}> = z
  .object({
    title: chatTitleSchema,
  })
  .strict();

export type RenameChatSessionRequest = z.output<
  typeof renameChatSessionRequestSchema
>;

export const renameChatSessionResponseSchema: z.ZodObject<{
  renamed: z.ZodBoolean;
  title: z.ZodString;
}> = z.object({
  renamed: z.boolean(),
  title: chatTitleSchema,
});

export type RenameChatSessionResponse = z.output<
  typeof renameChatSessionResponseSchema
>;

export const archiveChatSessionResponseSchema: z.ZodObject<{
  archived: z.ZodBoolean;
}> = z.object({
  archived: z.boolean(),
});

export type ArchiveChatSessionResponse = z.output<
  typeof archiveChatSessionResponseSchema
>;

export const deleteChatSessionResponseSchema: z.ZodObject<{
  deleted: z.ZodBoolean;
}> = z.object({
  deleted: z.boolean(),
});

export type DeleteChatSessionResponse = z.output<
  typeof deleteChatSessionResponseSchema
>;
