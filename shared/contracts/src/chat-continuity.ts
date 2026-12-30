import { z } from "@brains/utils/zod";
import { chatIdSchema, type Strict } from "./chat-field-schemas";

// A private working copy, never conversation content or a saved entry.
export const chatCanvasLimit = 250_000;
interface ApplicationSource {
  entityType: string;
  id: string;
  updated: string;
  requirements?: number[] | undefined;
}
const applicationSources: z.ZodType<ApplicationSource[], ApplicationSource[]> =
  z
    .array(
      z.strictObject({
        entityType: chatIdSchema,
        id: chatIdSchema,
        updated: z.string().max(80),
        requirements: z
          .array(z.number().int().min(1).max(30))
          .max(30)
          .optional(),
      }),
    )
    .min(1)
    .max(41);
export const chatCanvasSchema: Strict<{
  application: z.ZodOptional<typeof applicationSources>;
  entityType: z.ZodString;
  id: z.ZodString;
  baseContentHash: z.ZodString;
  body: z.ZodString;
  folded: z.ZodBoolean;
  cursor: z.ZodNumber;
}> = z.strictObject({
  entityType: chatIdSchema,
  id: chatIdSchema,
  baseContentHash: chatIdSchema,
  body: z.string().max(chatCanvasLimit),
  folded: z.boolean(),
  application: applicationSources.optional(),
  cursor: z.number().int().min(0).max(chatCanvasLimit),
});
export const chatCanvasStateSchema: Strict<{
  revision: z.ZodString;
  value: z.ZodNullable<typeof chatCanvasSchema>;
}> = z.strictObject({
  revision: z.string().max(64),
  value: chatCanvasSchema.nullable(),
});
export const chatCanvasRequestSchema: Strict<{
  expectedUserId: z.ZodString;
  session: z.ZodString;
  canvas: z.ZodNullable<typeof chatCanvasStateSchema>;
}> = z.strictObject({
  expectedUserId: chatIdSchema,
  session: chatIdSchema,
  canvas: chatCanvasStateSchema.nullable(),
});
export const chatCanvasResponseSchema: Strict<{
  revision: z.ZodString;
  value: z.ZodNullable<typeof chatCanvasSchema>;
  conflict: z.ZodBoolean;
}> = chatCanvasStateSchema.extend({ conflict: z.boolean() });
export type ChatCanvas = z.output<typeof chatCanvasSchema>;
export type ChatCanvasState = z.output<typeof chatCanvasStateSchema>;
export type ChatCanvasRequest = z.output<typeof chatCanvasRequestSchema>;
export type ChatCanvasResponse = z.output<typeof chatCanvasResponseSchema>;

const draftText = z.string().max(32000);
const markedAt = z.string().datetime({ offset: true });
type DraftSchema = Strict<{ text: z.ZodString; revision: z.ZodString }>;
export const chatContinuityRequestSchema: Strict<{
  expectedUserId: z.ZodString;
  session: z.ZodOptional<z.ZodNullable<z.ZodString>>;
  pin: z.ZodOptional<
    Strict<{
      id: z.ZodString;
      pinned: z.ZodBoolean;
      at: z.ZodOptional<z.ZodString>;
    }>
  >;
  projectLink: z.ZodOptional<
    Strict<{
      conversationId: z.ZodString;
      projectId: z.ZodString;
      linked: z.ZodBoolean;
    }>
  >;
  bookmark: z.ZodOptional<
    Strict<{
      conversationId: z.ZodString;
      messageId: z.ZodString;
      saved: z.ZodBoolean;
      at: z.ZodOptional<z.ZodString>;
    }>
  >;
  read: z.ZodOptional<Strict<{ id: z.ZodString; at: z.ZodString }>>;
  draft: z.ZodOptional<DraftSchema>;
}> = z.strictObject({
  expectedUserId: chatIdSchema,
  // Omit for marks only; null explicitly selects the new-conversation draft.
  session: chatIdSchema.nullable().optional(),
  // The later of two marks on one thing is kept; one without a time is older.
  pin: z
    .strictObject({
      id: chatIdSchema,
      pinned: z.boolean(),
      at: markedAt.optional(),
    })
    .optional(),
  projectLink: z
    .strictObject({
      conversationId: chatIdSchema,
      projectId: z.string().regex(/^work-[a-f0-9]{64}$/),
      linked: z.boolean(),
    })
    .optional(),
  bookmark: z
    .strictObject({
      conversationId: chatIdSchema,
      messageId: chatIdSchema,
      saved: z.boolean(),
      at: markedAt.optional(),
    })
    .optional(),
  read: z
    .strictObject({
      id: chatIdSchema,
      at: markedAt,
    })
    .optional(),
  draft: z
    .strictObject({ text: draftText, revision: z.string().max(64) })
    .optional(),
});
export const chatContinuitySchema: Strict<{
  since: z.ZodNumber;
  pins: z.ZodArray<z.ZodString>;
  projectLinks: z.ZodOptional<
    z.ZodArray<z.ZodTuple<[z.ZodString, z.ZodString], null>>
  >;
  bookmarks: z.ZodOptional<
    z.ZodArray<z.ZodTuple<[z.ZodString, z.ZodString], null>>
  >;
  read: z.ZodArray<z.ZodTuple<[z.ZodString, z.ZodString], null>>;
  draft: DraftSchema;
  conflict: z.ZodBoolean;
}> = z.strictObject({
  since: z.number(),
  pins: z.array(chatIdSchema).max(500),
  projectLinks: z
    .array(z.tuple([chatIdSchema, chatIdSchema]))
    .max(500)
    .optional(),
  bookmarks: z
    .array(z.tuple([chatIdSchema, chatIdSchema]))
    .max(500)
    .optional(),
  read: z.array(z.tuple([chatIdSchema, z.string()])).max(500),
  draft: z.strictObject({ text: draftText, revision: z.string() }),
  conflict: z.boolean(),
});
export type ChatContinuityRequest = z.output<
  typeof chatContinuityRequestSchema
>;
export type ChatContinuity = z.output<typeof chatContinuitySchema>;
