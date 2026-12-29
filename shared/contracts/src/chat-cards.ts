import { z } from "@brains/utils/zod";
import { sourceBrainSchema } from "./ask-box";
import {
  chatIdSchema,
  chatLinkUrlSchema,
  type Loose,
} from "./chat-field-schemas";

const chatToolApprovalCardSchema: Loose<{
  kind: z.ZodLiteral<"tool-approval">;
  playbookLabel: z.ZodOptional<z.ZodString>;
  id: z.ZodString;
  toolCallId: z.ZodOptional<z.ZodString>;
  toolName: z.ZodString;
  input: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  summary: z.ZodString;
  completionSummary: z.ZodOptional<z.ZodString>;
  preview: z.ZodOptional<z.ZodString>;
  state: z.ZodEnum<{
    "approval-requested": "approval-requested";
    "approval-responded": "approval-responded";
    "output-available": "output-available";
    "output-denied": "output-denied";
    "output-error": "output-error";
  }>;
  output: z.ZodOptional<z.ZodUnknown>;
  error: z.ZodOptional<z.ZodString>;
}> = z.looseObject({
  kind: z.literal("tool-approval"),
  playbookLabel: z.string().optional(),
  id: chatIdSchema,
  toolCallId: chatIdSchema.optional(),
  toolName: z.string().trim().min(1).max(256),
  input: z.record(z.string(), z.unknown()).optional(),
  summary: z.string().max(4_096),
  completionSummary: z.string().max(4_096).optional(),
  preview: z.string().max(100_000).optional(),
  state: z.enum([
    "approval-requested",
    "approval-responded",
    "output-available",
    "output-denied",
    "output-error",
  ]),
  output: z.unknown().optional(),
  error: z.string().max(4_096).optional(),
});

const chatAttachmentCardSourceSchema: Loose<{
  entityType: z.ZodOptional<z.ZodString>;
  entityId: z.ZodOptional<z.ZodString>;
  attachmentType: z.ZodOptional<z.ZodString>;
}> = z.looseObject({
  entityType: z.string().trim().min(1).max(128).optional(),
  entityId: chatIdSchema.optional(),
  attachmentType: z.string().trim().min(1).max(128).optional(),
});

const chatAttachmentCardDataSchema: Loose<{
  mediaType: z.ZodString;
  url: z.ZodString;
  downloadUrl: z.ZodOptional<z.ZodString>;
  previewUrl: z.ZodOptional<z.ZodString>;
  filename: z.ZodOptional<z.ZodString>;
  sizeBytes: z.ZodOptional<z.ZodNumber>;
  source: z.ZodOptional<typeof chatAttachmentCardSourceSchema>;
}> = z.looseObject({
  mediaType: z.string().trim().min(1).max(255),
  url: chatLinkUrlSchema,
  downloadUrl: chatLinkUrlSchema.optional(),
  previewUrl: chatLinkUrlSchema.optional(),
  filename: z.string().trim().min(1).max(255).optional(),
  sizeBytes: z.number().int().nonnegative().optional(),
  source: chatAttachmentCardSourceSchema.optional(),
});

export const chatAttachmentCardSchema: Loose<{
  kind: z.ZodLiteral<"attachment">;
  id: z.ZodString;
  jobId: z.ZodOptional<z.ZodString>;
  title: z.ZodString;
  description: z.ZodOptional<z.ZodString>;
  attachment: typeof chatAttachmentCardDataSchema;
}> = z.looseObject({
  kind: z.literal("attachment"),
  id: chatIdSchema,
  jobId: chatIdSchema.optional(),
  title: z.string().max(4_096),
  description: z.string().max(20_000).optional(),
  attachment: chatAttachmentCardDataSchema,
});

export const chatSourceCitationSchema: Loose<{
  id: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  source: z.ZodString;
  url: z.ZodOptional<z.ZodString>;
  entityType: z.ZodOptional<z.ZodString>;
  entityId: z.ZodOptional<z.ZodString>;
  excerpt: z.ZodOptional<z.ZodString>;
  provenance: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  brain: z.ZodOptional<typeof sourceBrainSchema>;
  address: z.ZodOptional<z.ZodString>;
}> = z.looseObject({
  id: chatIdSchema,
  title: z.string().max(4_096).optional(),
  source: z.string().trim().min(1).max(512),
  url: chatLinkUrlSchema.optional(),
  entityType: z.string().trim().min(1).max(128).optional(),
  entityId: chatIdSchema.optional(),
  excerpt: z.string().max(20_000).optional(),
  provenance: z.record(z.string(), z.unknown()).optional(),
  brain: sourceBrainSchema.optional(),
  /** The address of another brain's entry, `@yeehaa.io/post/x`. */
  address: z.string().trim().min(1).max(1_024).optional(),
});

export const chatSourcesCardSchema: Loose<{
  kind: z.ZodLiteral<"sources">;
  id: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  sources: z.ZodArray<typeof chatSourceCitationSchema>;
}> = z.looseObject({
  kind: z.literal("sources"),
  id: chatIdSchema,
  title: z.string().max(4_096).optional(),
  sources: z.array(chatSourceCitationSchema).min(1).max(100),
});

const chatSuggestedActionSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      type: z.ZodLiteral<"prompt">;
      id: z.ZodString;
      label: z.ZodString;
      prompt: z.ZodString;
      description: z.ZodOptional<z.ZodString>;
    }>,
    z.ZodObject<{
      type: z.ZodLiteral<"event">;
      id: z.ZodString;
      label: z.ZodString;
      event: z.ZodString;
      fromState: z.ZodOptional<z.ZodString>;
      description: z.ZodOptional<z.ZodString>;
    }>,
  ],
  "type"
> = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("prompt"),
    id: chatIdSchema,
    label: z.string().trim().min(1).max(256),
    prompt: z.string().min(1).max(100_000),
    description: z.string().max(4_096).optional(),
  }),
  z.object({
    type: z.literal("event"),
    id: chatIdSchema,
    label: z.string().trim().min(1).max(256),
    event: z.string().trim().min(1).max(256),
    fromState: z.string().trim().min(1).max(256).optional(),
    description: z.string().max(4_096).optional(),
  }),
]);

export const chatActionsCardSchema: Loose<{
  kind: z.ZodLiteral<"actions">;
  id: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  actions: z.ZodArray<typeof chatSuggestedActionSchema>;
}> = z.looseObject({
  kind: z.literal("actions"),
  id: chatIdSchema,
  title: z.string().max(4_096).optional(),
  actions: z.array(chatSuggestedActionSchema).min(1).max(100),
});

export const chatCardSchema: z.ZodDiscriminatedUnion<
  [
    typeof chatToolApprovalCardSchema,
    typeof chatAttachmentCardSchema,
    typeof chatSourcesCardSchema,
    typeof chatActionsCardSchema,
  ],
  "kind"
> = z.discriminatedUnion("kind", [
  chatToolApprovalCardSchema,
  chatAttachmentCardSchema,
  chatSourcesCardSchema,
  chatActionsCardSchema,
]);

export type ChatCard = z.output<typeof chatCardSchema>;
