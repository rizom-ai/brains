import { z } from "@brains/utils/zod";
import { emailImapConfigSchema } from "./inbound-email";

// Unset env vars interpolate to empty strings in brain.yaml; an optional
// outbound setting left empty means "absent", not invalid — inbound-only
// postures must still boot.
const optionalConfigString: z.ZodOptional<
  z.ZodUnion<
    [z.ZodPipe<z.ZodString, z.ZodTransform<undefined, string>>, z.ZodString]
  >
> = z
  .string()
  .max(0)
  .transform((): undefined => undefined)
  .or(z.string().min(1))
  .optional();

type SmtpConfigSchema = z.ZodObject<{
  host: typeof optionalConfigString;
  port: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
  user: typeof optionalConfigString;
  password: typeof optionalConfigString;
}>;
/** The relay an SMTP transport hands mail to. Port 587 takes STARTTLS,
 * which is required; port 465 takes implicit TLS. */
const smtpConfigSchema: SmtpConfigSchema = z.object({
  host: optionalConfigString,
  port: z.coerce.number().int().min(1).max(65_535).default(587),
  user: optionalConfigString,
  password: optionalConfigString,
});

/** Deployment authorizes the endpoint; only the owner supplies its credentials. */
export const ownerSmtpSchema: z.ZodObject<
  {
    host: z.ZodPipe<z.ZodString, z.ZodCustomStringFormat<"hostname">>;
    port: z.ZodDefault<
      z.ZodUnion<readonly [z.ZodLiteral<465>, z.ZodLiteral<587>]>
    >;
  },
  z.core.$strict
> = z.strictObject({
  host: z.string().trim().toLowerCase().pipe(z.hostname()),
  port: z.union([z.literal(465), z.literal(587)]).default(587),
});

export const emailConfigSchema: z.ZodObject<{
  ownerResend: z.ZodOptional<z.ZodBoolean>;
  ownerLettermint: z.ZodOptional<z.ZodBoolean>;
  ownerSmtp: z.ZodOptional<typeof ownerSmtpSchema>;
  transport: z.ZodDefault<z.ZodEnum<{ resend: "resend"; smtp: "smtp" }>>;
  apiKey: typeof optionalConfigString;
  from: typeof optionalConfigString;
  smtp: z.ZodOptional<SmtpConfigSchema>;
  imap: z.ZodOptional<typeof emailImapConfigSchema>;
}> = z.object({
  ownerResend: z.boolean().optional(),
  ownerLettermint: z.boolean().optional(),
  ownerSmtp: ownerSmtpSchema.optional(),
  transport: z.enum(["resend", "smtp"]).default("resend"),
  apiKey: optionalConfigString,
  /** The address mail is sent from; the brain's name goes before it. */
  from: optionalConfigString,
  smtp: smtpConfigSchema.optional(),
  imap: emailImapConfigSchema.optional(),
});

export type EmailConfig = z.output<typeof emailConfigSchema>;
export type EmailConfigInput = z.input<typeof emailConfigSchema>;
