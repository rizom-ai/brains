import { baseEntityParserSchema } from "@brains/sdk/internal/entity-runtime";
import { inboxItemIdSchema } from "@brains/sdk/internal/service-runtime";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";

export const emailReplyDraftStatusSchema: z.ZodEnum<{
  draft: "draft";
  sent: "sent";
}> = z.enum(["draft", "sent"]);

type EmailReplyDraftFrontmatterSchema = z.ZodObject<{
  mailItemId: typeof inboxItemIdSchema;
  revision: z.ZodNumber;
  status: typeof emailReplyDraftStatusSchema;
  sentAt: z.ZodOptional<z.ZodISODateTime>;
  providerDeliveryId: z.ZodOptional<z.ZodString>;
}>;

/** A reply is saved as often as the operator likes, and each revision sent once. */
export const replyDraftMachine: StateMachine<
  EmailReplyDraftStatus,
  "save" | "send"
> = defineStateMachine({
  name: "email reply draft",
  initial: ["draft"],
  states: ["draft", "sent"],
  steps: {
    /** Saved again after it was sent, it is a new revision to send. */
    save: { from: ["draft", "sent"], to: "draft" },
    send: { from: ["draft"], to: "sent" },
  },
});

export const emailReplyDraftFrontmatterSchema: EmailReplyDraftFrontmatterSchema =
  z.strictObject({
    mailItemId: inboxItemIdSchema.meta({ studioWidget: "provenance" }),
    revision: z.number().int().positive().meta({ studioWidget: "hidden" }),
    status: emailReplyDraftStatusSchema,
    sentAt: z.iso.datetime().optional().meta({ studioWidget: "provenance" }),
    providerDeliveryId: z
      .string()
      .trim()
      .min(1)
      .max(1_000)
      .optional()
      .meta({ studioWidget: "hidden" }),
  });

type EmailReplyDraftMetadataSchema = z.ZodObject<
  Pick<
    EmailReplyDraftFrontmatterSchema["shape"],
    "mailItemId" | "revision" | "status" | "sentAt" | "providerDeliveryId"
  >
>;

const emailReplyDraftMetadataSchema: EmailReplyDraftMetadataSchema =
  emailReplyDraftFrontmatterSchema.pick({
    mailItemId: true,
    revision: true,
    status: true,
    sentAt: true,
    providerDeliveryId: true,
  });

export const emailReplyDraftSchema: ReturnType<
  typeof baseEntityParserSchema.extend<{
    entityType: z.ZodLiteral<"email-reply-draft">;
    metadata: EmailReplyDraftMetadataSchema;
  }>
> = baseEntityParserSchema.extend({
  entityType: z.literal("email-reply-draft"),
  metadata: emailReplyDraftMetadataSchema,
});

export const emailReplyTextSchema: z.ZodString = z
  .string()
  .trim()
  .min(1)
  .max(20_000);

export type EmailReplyDraftStatus = z.output<
  typeof emailReplyDraftStatusSchema
>;
export type EmailReplyDraftFrontmatter = z.output<
  typeof emailReplyDraftFrontmatterSchema
>;
export type EmailReplyDraftMetadata = z.output<
  typeof emailReplyDraftMetadataSchema
>;
export type EmailReplyDraftEntity = z.output<typeof emailReplyDraftSchema>;
