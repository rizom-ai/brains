import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

/**
 * An address as a mail wrote it: a name, an @ and a domain. `z.email()` is for
 * an address somebody types. It refuses letters outside ASCII, two dots in a
 * row and a domain without a dot, and mail arrives from and to all of those.
 */
export const writtenEmailAddressSchema: z.ZodString = z
  .string()
  .regex(/^.+@[^\s@]+$/s);

type InboundEmailAddressSchema = z.ZodObject<
  { name: z.ZodOptional<z.ZodString>; address: z.ZodString },
  z.core.$strict
>;

export const inboundEmailAddressSchema: InboundEmailAddressSchema =
  z.strictObject({
    name: z.string().min(1).optional(),
    address: writtenEmailAddressSchema,
  });

export type InboundEmailAddress = z.output<typeof inboundEmailAddressSchema>;

type InboundEmailSenderSchema = z.ZodObject<
  {
    personId: z.ZodString;
    displayName: z.ZodString;
    permissionLevel: z.ZodEnum<{
      admin: "admin";
      trusted: "trusted";
      public: "public";
    }>;
  },
  z.core.$strict
>;

export const inboundEmailSenderSchema: InboundEmailSenderSchema =
  z.strictObject({
    personId: z.string().min(1).max(200),
    displayName: z.string().trim().min(1).max(200),
    permissionLevel: z.enum(["admin", "trusted", "public"]),
  });

export type InboundEmailSender = z.output<typeof inboundEmailSenderSchema>;

type InboundEmailSchema = z.ZodObject<
  {
    messageId: z.ZodString;
    sourceRef: z.ZodString;
    threadId: z.ZodOptional<z.ZodString>;
    from: z.ZodOptional<InboundEmailAddressSchema>;
    replyTo: z.ZodOptional<InboundEmailAddressSchema>;
    to: z.ZodArray<InboundEmailAddressSchema>;
    subject: z.ZodString;
    receivedAt: z.ZodISODateTime;
    text: z.ZodString;
    html: z.ZodOptional<z.ZodString>;
    headers: z.ZodObject<
      {
        listUnsubscribe: z.ZodOptional<z.ZodString>;
        listId: z.ZodOptional<z.ZodString>;
        autoSubmitted: z.ZodOptional<z.ZodString>;
        autoResponseSuppress: z.ZodOptional<z.ZodString>;
        precedence: z.ZodOptional<z.ZodString>;
        inReplyTo: z.ZodOptional<z.ZodString>;
        references: z.ZodOptional<z.ZodArray<z.ZodString>>;
      },
      z.core.$strict
    >;
    sender: z.ZodOptional<InboundEmailSenderSchema>;
  },
  z.core.$strict
>;

export const inboundEmailSchema: InboundEmailSchema = z.strictObject({
  messageId: z.string().min(1),
  sourceRef: z.string().min(1),
  threadId: z.string().min(1).optional(),
  /** Absent when the mail names no address it came from. */
  from: inboundEmailAddressSchema.optional(),
  replyTo: inboundEmailAddressSchema.optional(),
  to: z.array(inboundEmailAddressSchema),
  subject: z.string(),
  receivedAt: z.iso.datetime(),
  text: z.string(),
  html: z.string().min(1).optional(),
  headers: z.strictObject({
    listUnsubscribe: z.string().min(1).optional(),
    listId: z.string().min(1).optional(),
    autoSubmitted: z.string().min(1).optional(),
    autoResponseSuppress: z.string().min(1).optional(),
    precedence: z.string().min(1).optional(),
    inReplyTo: z.string().min(1).optional(),
    references: z.array(z.string().min(1)).optional(),
  }),
  sender: inboundEmailSenderSchema.optional(),
});

export type InboundEmail = z.output<typeof inboundEmailSchema>;

type InboundEmailAckSchema = z.ZodObject<Record<string, never>, z.core.$strict>;

/** An acknowledgement carries nothing; it exists or it does not. */
export const inboundEmailAckSchema: InboundEmailAckSchema = z.strictObject({});

/**
 * The email interface hands a received email to its triage owner. Only an
 * acknowledgement advances the mailbox cursor; anything else leaves the
 * email to be read again.
 */
export const inboundEmailContract: BusContract<
  InboundEmailSchema,
  InboundEmailAckSchema,
  "request"
> = defineBusContract({
  channel: "email:inbound",
  request: inboundEmailSchema,
  response: inboundEmailAckSchema,
  delivery: "request",
});
