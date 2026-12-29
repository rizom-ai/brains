import { z } from "@brains/utils/zod";
import { askedBeforeSchema } from "./agent-response";
import { chatToolResultSchema } from "./chat-actions";
import {
  chatActionsCardSchema,
  chatAttachmentCardSchema,
  chatSourcesCardSchema,
} from "./chat-cards";
import {
  chatIdSchema,
  chatLinkUrlSchema,
  type Loose,
} from "./chat-field-schemas";

const chatJobStatusValueSchema: z.ZodEnum<{
  pending: "pending";
  processing: "processing";
  completed: "completed";
  failed: "failed";
}> = z.enum(["pending", "processing", "completed", "failed"]);

export type ChatJobStatusValue = z.output<typeof chatJobStatusValueSchema>;

export const chatProgressEventSchema: Loose<{
  type: z.ZodEnum<{ job: "job"; batch: "batch" }>;
  status: typeof chatJobStatusValueSchema;
  operationType: z.ZodEnum<{
    file_operations: "file_operations";
    content_operations: "content_operations";
    data_processing: "data_processing";
    batch_processing: "batch_processing";
  }>;
  operationTarget: z.ZodOptional<z.ZodString>;
  message: z.ZodOptional<z.ZodString>;
  progress: z.ZodOptional<
    z.ZodObject<{
      current: z.ZodNumber;
      total: z.ZodNumber;
      percentage: z.ZodNumber;
    }>
  >;
}> = z.looseObject({
  type: z.enum(["job", "batch"]),
  status: chatJobStatusValueSchema,
  operationType: z.enum([
    "file_operations",
    "content_operations",
    "data_processing",
    "batch_processing",
  ]),
  operationTarget: z.string().max(1_024).optional(),
  message: z.string().max(4_096).optional(),
  progress: z
    .object({
      current: z.number().nonnegative(),
      total: z.number().nonnegative(),
      percentage: z.number().min(0).max(100),
    })
    .optional(),
});

export type ChatProgressEvent = z.output<typeof chatProgressEventSchema>;

export const chatToolStatusEventSchema: Loose<{
  status: z.ZodEnum<{
    "tool-running": "tool-running";
    "tool-completed": "tool-completed";
    "tool-awaiting-approval": "tool-awaiting-approval";
    "tool-failed": "tool-failed";
  }>;
  toolName: z.ZodString;
  error: z.ZodOptional<z.ZodString>;
}> = z.looseObject({
  status: z.enum([
    "tool-running",
    "tool-completed",
    "tool-awaiting-approval",
    "tool-failed",
  ]),
  toolName: z.string().trim().min(1).max(256),
  error: z.string().max(4_096).optional(),
});

export type ChatToolStatusEvent = z.output<typeof chatToolStatusEventSchema>;
export type ChatToolStatusValue = ChatToolStatusEvent["status"];

/**
 * Version-1 wire events emitted by the Chat stream. These are transport and
 * server-owned lifecycle facts, not assembled UI messages or host view state.
 */
export const chatProtocolEventSchema: z.ZodDiscriminatedUnion<
  [
    Loose<{
      type: z.ZodLiteral<"start">;
      messageId: z.ZodOptional<z.ZodString>;
    }>,
    Loose<{ type: z.ZodLiteral<"start-step"> }>,
    Loose<{ type: z.ZodLiteral<"finish-step"> }>,
    Loose<{
      type: z.ZodLiteral<"finish">;
      finishReason: z.ZodOptional<
        z.ZodEnum<{
          length: "length";
          error: "error";
          stop: "stop";
          "content-filter": "content-filter";
          "tool-calls": "tool-calls";
          other: "other";
        }>
      >;
    }>,
    Loose<{
      type: z.ZodLiteral<"abort">;
      reason: z.ZodOptional<z.ZodString>;
    }>,
    Loose<{ type: z.ZodLiteral<"error">; errorText: z.ZodString }>,
    Loose<{ type: z.ZodLiteral<"text-start">; id: z.ZodString }>,
    Loose<{
      type: z.ZodLiteral<"text-delta">;
      id: z.ZodString;
      delta: z.ZodString;
    }>,
    Loose<{ type: z.ZodLiteral<"text-end">; id: z.ZodString }>,
    Loose<{ type: z.ZodLiteral<"reasoning-start">; id: z.ZodString }>,
    Loose<{
      type: z.ZodLiteral<"reasoning-delta">;
      id: z.ZodString;
      delta: z.ZodString;
    }>,
    Loose<{ type: z.ZodLiteral<"reasoning-end">; id: z.ZodString }>,
    Loose<{
      type: z.ZodLiteral<"tool-input-start">;
      toolCallId: z.ZodString;
      toolName: z.ZodString;
      title: z.ZodOptional<z.ZodString>;
    }>,
    Loose<{
      type: z.ZodLiteral<"tool-input-delta">;
      toolCallId: z.ZodString;
      inputTextDelta: z.ZodString;
    }>,
    Loose<{
      type: z.ZodLiteral<"tool-input-available">;
      toolCallId: z.ZodString;
      toolName: z.ZodString;
      input: z.ZodUnknown;
      title: z.ZodOptional<z.ZodString>;
    }>,
    Loose<{
      type: z.ZodLiteral<"tool-input-error">;
      toolCallId: z.ZodString;
      toolName: z.ZodString;
      input: z.ZodUnknown;
      errorText: z.ZodString;
      title: z.ZodOptional<z.ZodString>;
    }>,
    Loose<{
      type: z.ZodLiteral<"tool-approval-request">;
      playbookLabel: z.ZodOptional<z.ZodString>;
      approvalId: z.ZodString;
      toolCallId: z.ZodString;
    }>,
    Loose<{
      type: z.ZodLiteral<"tool-output-available">;
      toolCallId: z.ZodString;
      output: z.ZodUnknown;
      preliminary: z.ZodOptional<z.ZodBoolean>;
    }>,
    Loose<{
      type: z.ZodLiteral<"tool-output-error">;
      toolCallId: z.ZodString;
      errorText: z.ZodString;
    }>,
    Loose<{
      type: z.ZodLiteral<"tool-output-denied">;
      toolCallId: z.ZodString;
    }>,
    Loose<{
      type: z.ZodLiteral<"source-url">;
      sourceId: z.ZodString;
      url: z.ZodString;
      title: z.ZodOptional<z.ZodString>;
    }>,
    Loose<{
      type: z.ZodLiteral<"source-document">;
      sourceId: z.ZodString;
      mediaType: z.ZodString;
      title: z.ZodString;
      filename: z.ZodOptional<z.ZodString>;
    }>,
    Loose<{
      type: z.ZodLiteral<"file">;
      url: z.ZodString;
      mediaType: z.ZodString;
    }>,
    Loose<{
      type: z.ZodLiteral<"data-progress">;
      id: z.ZodOptional<z.ZodString>;
      data: typeof chatProgressEventSchema;
      transient: z.ZodOptional<z.ZodBoolean>;
    }>,
    Loose<{
      type: z.ZodLiteral<"data-status">;
      id: z.ZodOptional<z.ZodString>;
      data: typeof chatToolStatusEventSchema;
      transient: z.ZodOptional<z.ZodBoolean>;
    }>,
    Loose<{
      type: z.ZodLiteral<"data-tool-result">;
      id: z.ZodOptional<z.ZodString>;
      data: typeof chatToolResultSchema;
      transient: z.ZodOptional<z.ZodBoolean>;
    }>,
    Loose<{
      type: z.ZodLiteral<"data-actions">;
      id: z.ZodOptional<z.ZodString>;
      data: typeof chatActionsCardSchema;
      transient: z.ZodOptional<z.ZodBoolean>;
    }>,
    Loose<{
      type: z.ZodLiteral<"data-sources">;
      id: z.ZodOptional<z.ZodString>;
      data: typeof chatSourcesCardSchema;
      transient: z.ZodOptional<z.ZodBoolean>;
    }>,
    Loose<{
      type: z.ZodLiteral<"data-asked-before">;
      id: z.ZodOptional<z.ZodString>;
      data: typeof askedBeforeSchema;
      transient: z.ZodOptional<z.ZodBoolean>;
    }>,
    Loose<{
      type: z.ZodLiteral<"data-attachment">;
      id: z.ZodOptional<z.ZodString>;
      data: typeof chatAttachmentCardSchema;
      transient: z.ZodOptional<z.ZodBoolean>;
    }>,
  ],
  "type"
> = z.discriminatedUnion("type", [
  z.looseObject({
    type: z.literal("start"),
    messageId: chatIdSchema.optional(),
  }),
  z.looseObject({ type: z.literal("start-step") }),
  z.looseObject({ type: z.literal("finish-step") }),
  z.looseObject({
    type: z.literal("finish"),
    finishReason: z
      .enum([
        "length",
        "error",
        "stop",
        "content-filter",
        "tool-calls",
        "other",
      ])
      .optional(),
  }),
  z.looseObject({
    type: z.literal("abort"),
    reason: z.string().max(4_096).optional(),
  }),
  z.looseObject({
    type: z.literal("error"),
    errorText: z.string().max(20_000),
  }),
  z.looseObject({ type: z.literal("text-start"), id: chatIdSchema }),
  z.looseObject({
    type: z.literal("text-delta"),
    id: chatIdSchema,
    delta: z.string().max(1_000_000),
  }),
  z.looseObject({ type: z.literal("text-end"), id: chatIdSchema }),
  z.looseObject({
    type: z.literal("reasoning-start"),
    id: chatIdSchema,
  }),
  z.looseObject({
    type: z.literal("reasoning-delta"),
    id: chatIdSchema,
    delta: z.string().max(1_000_000),
  }),
  z.looseObject({
    type: z.literal("reasoning-end"),
    id: chatIdSchema,
  }),
  z.looseObject({
    type: z.literal("tool-input-start"),
    toolCallId: chatIdSchema,
    toolName: z.string().trim().min(1).max(256),
    title: z.string().max(4_096).optional(),
  }),
  z.looseObject({
    type: z.literal("tool-input-delta"),
    toolCallId: chatIdSchema,
    inputTextDelta: z.string().max(1_000_000),
  }),
  z.looseObject({
    type: z.literal("tool-input-available"),
    toolCallId: chatIdSchema,
    toolName: z.string().trim().min(1).max(256),
    input: z.unknown(),
    title: z.string().max(4_096).optional(),
  }),
  z.looseObject({
    type: z.literal("tool-input-error"),
    toolCallId: chatIdSchema,
    toolName: z.string().trim().min(1).max(256),
    input: z.unknown(),
    errorText: z.string().max(20_000),
    title: z.string().max(4_096).optional(),
  }),
  z.looseObject({
    type: z.literal("tool-approval-request"),
    playbookLabel: z.string().optional(),
    approvalId: chatIdSchema,
    toolCallId: chatIdSchema,
  }),
  z.looseObject({
    type: z.literal("tool-output-available"),
    toolCallId: chatIdSchema,
    output: z.unknown(),
    preliminary: z.boolean().optional(),
  }),
  z.looseObject({
    type: z.literal("tool-output-error"),
    toolCallId: chatIdSchema,
    errorText: z.string().max(20_000),
  }),
  z.looseObject({
    type: z.literal("tool-output-denied"),
    toolCallId: chatIdSchema,
  }),
  z.looseObject({
    type: z.literal("source-url"),
    sourceId: chatIdSchema,
    url: chatLinkUrlSchema,
    title: z.string().max(4_096).optional(),
  }),
  z.looseObject({
    type: z.literal("source-document"),
    sourceId: chatIdSchema,
    mediaType: z.string().trim().min(1).max(255),
    title: z.string().max(4_096),
    filename: z.string().trim().min(1).max(255).optional(),
  }),
  z.looseObject({
    type: z.literal("file"),
    url: chatLinkUrlSchema,
    mediaType: z.string().trim().min(1).max(255),
  }),
  z.looseObject({
    type: z.literal("data-progress"),
    id: chatIdSchema.optional(),
    data: chatProgressEventSchema,
    transient: z.boolean().optional(),
  }),
  z.looseObject({
    type: z.literal("data-status"),
    id: chatIdSchema.optional(),
    data: chatToolStatusEventSchema,
    transient: z.boolean().optional(),
  }),
  z.looseObject({
    type: z.literal("data-tool-result"),
    id: chatIdSchema.optional(),
    data: chatToolResultSchema,
    transient: z.boolean().optional(),
  }),
  z.looseObject({
    type: z.literal("data-actions"),
    id: chatIdSchema.optional(),
    data: chatActionsCardSchema,
    transient: z.boolean().optional(),
  }),
  z.looseObject({
    type: z.literal("data-sources"),
    id: chatIdSchema.optional(),
    data: chatSourcesCardSchema,
    transient: z.boolean().optional(),
  }),
  // A published FAQ answered the visitor's question in the model's place.
  z.looseObject({
    type: z.literal("data-asked-before"),
    id: chatIdSchema.optional(),
    data: askedBeforeSchema,
    transient: z.boolean().optional(),
  }),
  z.looseObject({
    type: z.literal("data-attachment"),
    id: chatIdSchema.optional(),
    data: chatAttachmentCardSchema,
    transient: z.boolean().optional(),
  }),
]);

export type ChatProtocolEvent = z.output<typeof chatProtocolEventSchema>;

export const chatJobStatusSchema: Loose<{
  id: z.ZodString;
  status: typeof chatJobStatusValueSchema;
  message: z.ZodOptional<z.ZodString>;
}> = z.looseObject({
  id: chatIdSchema,
  status: chatJobStatusValueSchema,
  message: z.string().max(4_096).optional(),
});

export type ChatJobStatus = z.output<typeof chatJobStatusSchema>;
