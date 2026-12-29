import type { EnvVarDecl } from "@brains/utils/env-schema";

/**
 * Env vars consumed via brain.yaml interpolation for the brain's mail. Each
 * MAIL_* variable is also read under its former SETUP_EMAIL_* name until
 * 0.3.0 (@brains/utils/env-aliases).
 *
 * Mail is optional: without it the brain logs the first setup link and
 * offers manual invitation links, and the owner can connect a mail account
 * in Studio instead. Setting MAIL_API_KEY turns env-configured mail on, and
 * then the address it sends from and the owner's address must be set too.
 */
export const emailEnvSchema: EnvVarDecl[] = [
  {
    name: "MAIL_TO",
    requiredWhenSet: "MAIL_API_KEY",
    sensitive: true,
    description:
      "The owner's address: the first setup link and notifications go here",
  },
  {
    name: "MAIL_API_KEY",
    sensitive: true,
    description:
      "The Resend API key the brain's mail is sent with; setting it requires MAIL_TO and MAIL_FROM",
  },
  {
    name: "MAIL_FROM",
    requiredWhenSet: "MAIL_API_KEY",
    sensitive: true,
    description:
      "The address the brain's mail is sent from; the brain's name goes before it",
  },
  {
    name: "IMAP_USER",
    sensitive: true,
    description: "Optional inbound mailbox credential",
  },
  { name: "IMAP_PASSWORD", sensitive: true },
];
