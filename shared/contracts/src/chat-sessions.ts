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

/** In a chat's metadata: who its owner lets read and continue it. */
export const CHAT_SHARING_METADATA_KEY = "sharedWith" as const;

/** Everyone in the team, a people group, or certain people. */
export const chatSharingSchema: z.ZodDiscriminatedUnion<
  [
    Strict<{ kind: z.ZodLiteral<"team"> }>,
    Strict<{ kind: z.ZodLiteral<"group">; groupId: z.ZodString }>,
    Strict<{
      kind: z.ZodLiteral<"people">;
      personIds: z.ZodArray<z.ZodString>;
    }>,
  ],
  "kind"
> = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("team") }),
  z.strictObject({
    kind: z.literal("group"),
    groupId: z.string().min(1).max(200),
  }),
  z.strictObject({
    kind: z.literal("people"),
    personIds: z.array(z.string().min(1).max(200)).min(1).max(200),
  }),
]);

export type ChatSharing = z.output<typeof chatSharingSchema>;

type ChatPersonSchema = Strict<{
  id: z.ZodString;
  name: z.ZodString;
  you: z.ZodBoolean;
}>;
const chatPersonSchema: ChatPersonSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  you: z.boolean(),
});
export type ChatPerson = z.output<typeof chatPersonSchema>;

/** Who reads a chat, as one of them sees it; its owner may change that. */
export const chatReadersSchema: Strict<{
  sharing: z.ZodNullable<typeof chatSharingSchema>;
  readers: z.ZodArray<ChatPersonSchema>;
  groupName: z.ZodOptional<z.ZodString>;
  owned: z.ZodOptional<
    Strict<{
      held: z.ZodNumber;
      people: z.ZodArray<ChatPersonSchema>;
      groups: z.ZodArray<
        Strict<{
          id: z.ZodString;
          name: z.ZodString;
          people: z.ZodArray<ChatPersonSchema>;
        }>
      >;
    }>
  >;
}> = z.strictObject({
  sharing: chatSharingSchema.nullable(),
  /** The owner first. */
  readers: z.array(chatPersonSchema),
  /** The people group it is shared with. */
  groupName: z.string().optional(),
  /** Only for the owner. */
  owned: z
    .strictObject({
      /** How many answers stay with the owner, whoever reads along. */
      held: z.number().int().nonnegative(),
      /** Who it could be shared with. */
      people: z.array(chatPersonSchema),
      groups: z.array(
        z.strictObject({
          id: z.string().min(1),
          name: z.string().min(1),
          people: z.array(chatPersonSchema),
        }),
      ),
    })
    .optional(),
});

export type ChatReaders = z.output<typeof chatReadersSchema>;

export const shareChatRequestSchema: Strict<{
  sharing: z.ZodNullable<typeof chatSharingSchema>;
}> = z.strictObject({ sharing: chatSharingSchema.nullable() });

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
  shared: z.ZodOptional<Strict<{ owner: z.ZodOptional<z.ZodString> }>>;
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
  /** Others read it too; whose it is, when it is not the reader's own. */
  shared: z.strictObject({ owner: z.string().min(1).optional() }).optional(),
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
