import { z } from "@brains/utils/zod";
import { studioPageQuerySchema } from "./studio-page-context";
import {
  chatIdSchema,
  chatRelativeUrlSchema,
  chatTimestampSchema,
  chatUploadIdSchema,
  type Loose,
  type Strict,
} from "./chat-field-schemas";

export const chatTextPartSchema: z.ZodObject<{
  type: z.ZodLiteral<"text">;
  text: z.ZodString;
}> = z.object({
  type: z.literal("text"),
  text: z.string().max(1_000_000),
});

export type ChatTextPart = z.output<typeof chatTextPartSchema>;

export const chatFilePartSchema: z.ZodObject<{
  type: z.ZodLiteral<"file">;
  mediaType: z.ZodOptional<z.ZodString>;
  filename: z.ZodOptional<z.ZodString>;
  url: z.ZodString;
}> = z.object({
  type: z.literal("file"),
  mediaType: z.string().trim().min(1).max(255).optional(),
  filename: z.string().trim().min(1).max(255).optional(),
  url: z.string().min(1).max(2_000_000),
});

export type ChatFilePart = z.output<typeof chatFilePartSchema>;

export const chatUploadRefSchema: z.ZodObject<{
  kind: z.ZodLiteral<"upload">;
  id: z.ZodString;
}> = z.object({
  kind: z.literal("upload"),
  id: chatUploadIdSchema,
});

export type ChatUploadRef = z.output<typeof chatUploadRefSchema>;

export const chatUploadPartSchema: z.ZodObject<{
  type: z.ZodLiteral<"data-upload">;
  data: Loose<{ ref: typeof chatUploadRefSchema }>;
}> = z.object({
  type: z.literal("data-upload"),
  data: z.looseObject({ ref: chatUploadRefSchema }),
});

export type ChatUploadPart = z.output<typeof chatUploadPartSchema>;
export type ChatUploadPartData = ChatUploadPart["data"];

export const chatApprovalResponseSchema: z.ZodObject<{
  id: z.ZodString;
  approved: z.ZodBoolean;
  forPlaybook: z.ZodOptional<z.ZodBoolean>;
  toolCallId: z.ZodOptional<z.ZodString>;
  toolName: z.ZodOptional<z.ZodString>;
  input: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  title: z.ZodOptional<z.ZodString>;
}> = z.object({
  id: chatIdSchema,
  approved: z.boolean(),
  forPlaybook: z.boolean().optional(),
  toolCallId: chatIdSchema.optional(),
  toolName: z.string().trim().min(1).max(256).optional(),
  input: z.record(z.string(), z.unknown()).optional(),
  title: z.string().max(4_096).optional(),
});

export type ChatApprovalResponse = z.output<typeof chatApprovalResponseSchema>;

export const chatApprovalResponsePartSchema: Loose<{
  state: z.ZodLiteral<"approval-responded">;
  toolCallId: z.ZodOptional<z.ZodString>;
  toolName: z.ZodOptional<z.ZodString>;
  input: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  title: z.ZodOptional<z.ZodString>;
  approval: typeof chatApprovalResponseSchema;
}> = z.looseObject({
  state: z.literal("approval-responded"),
  toolCallId: chatIdSchema.optional(),
  toolName: z.string().trim().min(1).max(256).optional(),
  input: z.record(z.string(), z.unknown()).optional(),
  title: z.string().max(4_096).optional(),
  approval: chatApprovalResponseSchema,
});

export type ChatApprovalResponsePart = z.output<
  typeof chatApprovalResponsePartSchema
>;

export const chatMessageSchema: z.ZodObject<{
  id: z.ZodOptional<z.ZodString>;
  role: z.ZodEnum<{ user: "user"; assistant: "assistant"; system: "system" }>;
  parts: z.ZodOptional<z.ZodArray<z.ZodUnknown>>;
  content: z.ZodOptional<z.ZodString>;
}> = z.object({
  id: chatIdSchema.optional(),
  role: z.enum(["user", "assistant", "system"]),
  parts: z.array(z.unknown()).max(1_000).optional(),
  content: z.string().max(1_000_000).optional(),
});

export type ChatMessage = z.output<typeof chatMessageSchema>;
export type ChatMessageRole = ChatMessage["role"];

/**
 * The entry a question is about is open in an editor, which takes what the
 * answer changes. `unsaved` is what the person wrote there and has not saved.
 */
export const chatEditingSchema: Strict<{
  unsaved: z.ZodOptional<z.ZodString>;
}> = z.strictObject({ unsaved: z.string().max(1_000_000).optional() });

export type ChatEditing = z.output<typeof chatEditingSchema>;

/**
 * The page a question is about, as it stands: its filters. Without it, as in
 * Chat itself, the question is about the whole page.
 */
export const chatViewingSchema: Strict<{
  pageVersion: z.ZodOptional<z.ZodString>;
  page: z.ZodOptional<z.ZodString>;
  query: typeof studioPageQuerySchema;
}> = z.strictObject({
  page: z.string().min(1).max(200).optional(),
  /** What they had on screen, for "the first one" and the like. */
  pageVersion: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  query: studioPageQuerySchema,
});

export type ChatViewing = z.output<typeof chatViewingSchema>;

export const chatMessageRequestSchema: Strict<{
  id: z.ZodOptional<z.ZodString>;
  messages: z.ZodArray<typeof chatMessageSchema>;
  trigger: z.ZodOptional<z.ZodString>;
  editing: z.ZodOptional<typeof chatEditingSchema>;
  viewing: z.ZodOptional<typeof chatViewingSchema>;
}> = z
  .object({
    id: chatIdSchema.optional(),
    messages: z.array(chatMessageSchema).min(1).max(200),
    trigger: z.string().trim().min(1).max(64).optional(),
    editing: chatEditingSchema.optional(),
    viewing: chatViewingSchema.optional(),
  })
  .strict();

export type ChatMessageRequest = z.output<typeof chatMessageRequestSchema>;

export const chatUploadResponseSchema: Loose<{
  id: z.ZodString;
  ref: typeof chatUploadRefSchema;
  filename: z.ZodString;
  mediaType: z.ZodString;
  sizeBytes: z.ZodNumber;
  createdAt: z.ZodString;
  url: z.ZodString;
  downloadUrl: z.ZodString;
}> = z
  .looseObject({
    id: chatUploadIdSchema,
    ref: chatUploadRefSchema,
    filename: z.string().trim().min(1).max(255),
    mediaType: z.string().trim().min(1).max(255),
    sizeBytes: z.number().int().nonnegative(),
    createdAt: chatTimestampSchema,
    url: chatRelativeUrlSchema,
    downloadUrl: chatRelativeUrlSchema,
  })
  .refine((upload) => upload.id === upload.ref.id, {
    path: ["ref", "id"],
    message: "Upload response ids must match",
  });

export type ChatUploadResponse = z.output<typeof chatUploadResponseSchema>;
