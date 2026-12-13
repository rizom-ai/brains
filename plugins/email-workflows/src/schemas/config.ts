import { z } from "@brains/utils/zod";

type EmailWorkflowsConfigSchema = z.ZodObject<
  { automatedSenders: z.ZodDefault<z.ZodArray<z.ZodString>> },
  z.core.$strict
>;

/** A full address (`alerts@bank.example`) or a bare domain (`npmjs.com`). */
const automatedSenderSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^(?:[^@\s]+@)?[a-z0-9-]+(?:\.[a-z0-9-]+)+$/, {
    message: "Expected a full email address or a bare domain",
  });

export const emailWorkflowsConfigSchema: EmailWorkflowsConfigSchema =
  z.strictObject({
    // Senders whose mail is automated whatever its headers: filed without a
    // model call, at low priority, and left out of the default Inbox. A
    // domain also covers its subdomains.
    automatedSenders: z.array(automatedSenderSchema).default([]),
  });

export type EmailWorkflowsConfig = z.output<typeof emailWorkflowsConfigSchema>;
export type EmailWorkflowsConfigInput = z.input<
  typeof emailWorkflowsConfigSchema
>;
